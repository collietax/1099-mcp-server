// The ways this tool can be wrong, listed before the code. Each test is one of them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { check } from "../src/rules.js";
import { parsePayments } from "../src/csv.js";
import { deadlines } from "../src/deadlines.js";

const pay = (over = {}) => ({ payee: "Dana Reyes", classification: "individual", type: "services", method: "check", amount: 2000, ...over });
const one = (payments, year = 2026) => check({ tax_year: year, payments: [payments].flat() }).payees[0];
const boxes = (p) => p.forms.map((f) => `${f.form}:${f.box}:${f.amount}`);

test("uses last year's $600 threshold for 2026 payments, or misses the exact threshold", () => {
  assert.equal(one(pay({ amount: 1999.99 })).result, "no_form");
  assert.deepEqual(boxes(one(pay({ amount: 2000 }))), ["1099-NEC:1a:2000"]);
  assert.equal(one(pay({ amount: 600 }), 2025).result, "file");
  assert.equal(one(pay({ amount: 2099.99 }), 2027).result, "no_form");
  assert.equal(one(pay({ amount: 2100 }), 2027).result, "file");
});
test("reports card, PayPal or Venmo goods-and-services payments that belong on a 1099-K", () => {
  for (const method of ["card", "payment_app_goods_services"]) assert.equal(one(pay({ method, amount: 9000 })).result, "no_form");
  assert.deepEqual(boxes(one([pay({ method: "card", amount: 5000 }), pay({ method: "zelle", amount: 2500 })])), ["1099-NEC:1a:2500"]);
});
test("drops a Zelle or friends-and-family payment for work", () => {
  assert.equal(one(pay({ method: "zelle" })).result, "file");
  const p = one(pay({ method: "payment_app_friends_family" }));
  assert.equal(p.result, "file");
  assert.ok(p.notes.some((n) => /friends-and-family/.test(n)));
});
test("sends a form to a corporation, or forgets the legal and medical exceptions", () => {
  for (const classification of ["c_corporation", "s_corporation", "llc_c", "llc_s"]) {
    assert.equal(one(pay({ classification, amount: 50000 })).result, "no_form");
    assert.equal(one(pay({ classification, type: "attorney_fees" })).result, "file");
    assert.deepEqual(boxes(one(pay({ classification, type: "medical" }))), ["1099-MISC:6:2000"]);
    assert.deepEqual(boxes(one(pay({ classification, type: "attorney_gross_proceeds", amount: 600 }))), ["1099-MISC:10:600"]);
  }
});
test("treats every LLC alike", () => {
  assert.equal(one(pay({ classification: "llc_p" })).result, "file");
  assert.equal(one(pay({ classification: "llc_s" })).result, "no_form");
  assert.equal(one(pay({ classification: "unknown" })).result, "need_info");
});
test("asks for a W-9 that cannot change the answer", () => {
  assert.equal(one(pay({ classification: "unknown", amount: 500 })).result, "no_form");
  assert.equal(one(pay({ classification: "unknown", type: "attorney_fees" })).result, "file");
});
test("guesses when the payment method is unknown", () => {
  assert.equal(one(pay({ method: "unknown", amount: 3000 })).result, "need_info");
  assert.equal(one([pay({ amount: 2500 }), pay({ method: "unknown", amount: 3000 })]).result, "need_info");
  assert.equal(one(pay({ method: "unknown", amount: 100 })).result, "no_form");
  assert.equal(one(pay({ method: "unknown", amount: 9000, classification: "s_corporation" })).result, "no_form");
});
test("applies one threshold to payments that go in different boxes", () => {
  assert.equal(one([pay({ amount: 1500 }), pay({ type: "rent", amount: 1500 })]).result, "no_form");
  assert.deepEqual(boxes(one([pay({ amount: 1200 }), pay({ type: "attorney_fees", amount: 900 })])), ["1099-NEC:1a:2100"]);
  assert.deepEqual(boxes(one(pay({ type: "royalties", amount: 10 }))), ["1099-MISC:2:10"]);
});
test("reports rent paid to a property manager, or goods", () => {
  assert.equal(one(pay({ type: "rent_to_property_manager", amount: 30000 })).result, "no_form");
  assert.equal(one(pay({ type: "goods", amount: 30000 })).result, "no_form");
});
test("loses a form that backup withholding makes due under the threshold or for a corporation", () => {
  const p = one(pay({ amount: 500, federal_tax_withheld: 120 }));
  assert.equal(p.result, "file");
  assert.equal(p.forms[0].federal_tax_withheld, 120);
  assert.equal(one(pay({ classification: "c_corporation", amount: 500, federal_tax_withheld: 120 })).result, "file");
});
test("gives a 1099 to an employee, a foreign payee or a tax-exempt payee", () => {
  const wage = one(pay({ classification: "employee", amount: 9000 }));
  assert.equal(wage.result, "no_form");
  assert.match(wage.reasons.join(" "), /W-2/);
  const foreign = one(pay({ classification: "foreign", amount: 9000 }));
  assert.equal(foreign.result, "need_info");
  assert.match(foreign.reasons.join(" "), /W-8|1042-S/);
  assert.equal(one(pay({ classification: "tax_exempt_or_government", amount: 9000 })).result, "no_form");
});
test("splits one payee in two over capitals or spaces, or joins two payees", () => {
  const r = check({ tax_year: 2026, payments: [pay({ amount: 1000 }), pay({ payee: "  dana  REYES ", amount: 1000 }), pay({ payee: "Dana Reyes LLC", amount: 1000 })] });
  assert.equal(r.payees.length, 2);
  assert.equal(r.payees[0].result, "file");
});
test("hides two classifications for one payee", () => {
  const p = one([pay(), pay({ classification: "llc_s", amount: 5000 })]);
  assert.equal(p.result, "need_info");
  assert.match(p.reasons.join(" "), /different/);
});
test("keeps a classification given on only one row from the other rows", () => {
  assert.equal(one([pay({ classification: "unknown", amount: 1500 }), pay({ amount: 1500 })]).result, "file");
});
test("counts payments from another year, or in floating-point cents", () => {
  assert.equal(one([pay({ amount: 1500, date: "2025-12-31" }), pay({ amount: 1500, date: "2026-01-01" })]).result, "no_form");
  assert.equal(one([pay({ amount: 0.1 }), pay({ amount: 0.2 }), pay({ amount: 1999.7 })]).result, "file");
  assert.equal(check({ tax_year: 2026, payments: [pay({ date: "2025-05-01" })] }).left_out.length, 1);
});
test("counts a refund as a payment", () => assert.equal(one([pay({ amount: 2500 }), pay({ amount: -600 })]).result, "no_form"));
test("answers for a year whose rules it does not hold", () => assert.throws(() => check({ tax_year: 2024, payments: [pay()] }), /2025, 2026 and 2027/));
test("accepts a wrong date, amount or word in silence", () => {
  assert.throws(() => one(pay({ amount: Number.NaN })), /amount/);
  assert.throws(() => one(pay({ date: "2026-02-30" })), /date/);
  assert.throws(() => one(pay({ classification: "LLC" })), /classification/);
});
test("reads a CSV wrongly: quotes, commas, dollar signs, negatives in brackets, a BOM, CRLF", () => {
  const rows = parsePayments('\uFEFFPayee,Amount,Type,Method,Classification,Date\r\n"Reyes, Dana","$1,250.50",services,check,individual,2026-03-01\r\nReyes,(100.00),services,check,,\r\n');
  assert.equal(rows[0].payee, "Reyes, Dana");
  assert.equal(rows[0].amount, 1250.5);
  assert.equal(rows[1].amount, -100);
  assert.equal(rows[1].classification, "unknown");
});
test("reads a CSV with a missing column or a bad amount without saying where", () => {
  assert.throws(() => parsePayments("name,total\nA,1"), /payee/);
  assert.throws(() => parsePayments("payee,amount\nA,1\nB,twelve"), /line 3/);
});
test("takes a Social Security number", () => {
  assert.throws(() => parsePayments("payee,amount,ssn\nA,1,000-00-0000"), /ssn/i);
  assert.throws(() => parsePayments("payee,amount\nA 123-45-6789,1"), /line 2/);
  assert.throws(() => one(pay({ payee: "Dana 123-45-6789" })), /Social Security/);
});
test("gives the 1099-NEC the later 1099-MISC date, or ignores box 10's recipient date", () => {
  const d = deadlines(2026);
  assert.equal(d["1099-NEC"].irs_efile, "2027-02-01");
  assert.equal(d["1099-MISC"].irs_efile, "2027-03-31");
  assert.equal(d["1099-MISC"].recipient, "2027-02-01");
  assert.equal(d["1099-MISC"].recipient_box_8_or_10, "2027-02-16");
  assert.throws(() => deadlines(2025), /2026/);
});
test("says nothing about e-filing at 10 forms", () => {
  const many = Array.from({ length: 10 }, (_, i) => pay({ payee: `Payee ${i}` }));
  assert.match(check({ tax_year: 2026, payments: many }).next.join(" "), /must e-file/);
});
