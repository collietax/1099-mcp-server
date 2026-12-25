export const SOURCES = {
  instructions: "https://www.irs.gov/instructions/i1099mec",
  threshold2027: "https://www.irs.gov/pub/irs-drop/rp-26-35.pdf",
  k: "https://www.irs.gov/instructions/i1099k",
  efile: "https://www.irs.gov/filing/e-file-information-returns-with-iris",
};

export const CLASSIFICATIONS = ["individual", "partnership", "llc_p", "c_corporation", "s_corporation", "llc_c", "llc_s", "tax_exempt_or_government", "employee", "foreign", "unknown"];
export const TYPES = ["services", "attorney_fees", "attorney_gross_proceeds", "rent", "rent_to_property_manager", "royalties", "medical", "prizes_and_other_income", "goods"];
export const METHODS = ["check", "cash", "bank_transfer", "zelle", "card", "payment_app_goods_services", "payment_app_friends_family", "unknown"];

const GENERAL = { 2025: 60_000, 2026: 200_000, 2027: 210_000 };
export const YEARS = Object.keys(GENERAL).map(Number);
const CORPORATIONS = new Set(["c_corporation", "s_corporation", "llc_c", "llc_s"]);
const NETWORK = new Set(["card", "payment_app_goods_services"]);
const BOX = {
  services: ["1099-NEC", "1a"],
  attorney_fees: ["1099-NEC", "1a"],
  rent: ["1099-MISC", "1"],
  royalties: ["1099-MISC", "2", 1_000],
  prizes_and_other_income: ["1099-MISC", "3"],
  medical: ["1099-MISC", "6"],
  attorney_gross_proceeds: ["1099-MISC", "10", 60_000],
};
const EVEN_TO_A_CORPORATION = new Set(["attorney_fees", "attorney_gross_proceeds", "medical"]);
const SSN = /\b\d{3}-\d{2}-\d{4}\b/;

const cents = (n) => Math.round(n * 100);
const dollars = (c) => c / 100;
const money = (c) => `$${dollars(c).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const sum = (rows) => rows.reduce((total, row) => total + row.cents, 0);

function realDate(text) {
  const at = new Date(`${text}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === text;
}

function clean(payment, index) {
  const where = `Payment ${index + 1}`;
  const { payee, amount, date, classification = "unknown", type = "services", method = "unknown", federal_tax_withheld = 0 } = payment;
  if (typeof payee !== "string" || !payee.trim()) throw new Error(`${where}: payee is missing.`);
  if (SSN.test(payee)) throw new Error(`${where}: the payee holds what looks like a Social Security number. Take it out: this tool never needs one.`);
  if (!Number.isFinite(amount)) throw new Error(`${where}: amount must be a number.`);
  if (!Number.isFinite(federal_tax_withheld) || federal_tax_withheld < 0) throw new Error(`${where}: federal_tax_withheld must be zero or more.`);
  if (date && !realDate(date)) throw new Error(`${where}: date must be a real date, as YYYY-MM-DD.`);
  for (const [name, value, allowed] of [["classification", classification, CLASSIFICATIONS], ["type", type, TYPES], ["method", method, METHODS]])
    if (!allowed.includes(value)) throw new Error(`${where}: ${name} "${value}" is not one of ${allowed.join(", ")}.`);
  return { payee: payee.trim().replace(/\s+/g, " "), cents: cents(amount), date, classification, type, method, withheld: cents(federal_tax_withheld) };
}

/** The forms due if the payee is, or is not, a corporation, from the rows given. */
function formsFrom(rows, corporation, year) {
  const withheld = rows.reduce((total, row) => total + row.withheld, 0);
  const groups = new Map();
  for (const row of rows) {
    const box = BOX[row.type];
    if (!box || NETWORK.has(row.method)) continue;
    if (corporation && !EVEN_TO_A_CORPORATION.has(row.type) && !row.withheld) continue;
    const key = box.slice(0, 2).join(":");
    const group = groups.get(key) ?? { form: box[0], box: box[1], from: box[2] ?? GENERAL[year], cents: 0, withheld: 0 };
    group.cents += row.cents;
    group.withheld += row.withheld;
    groups.set(key, group);
  }
  const all = [...groups.values()].filter((g) => g.cents > 0);
  return { withheld, due: all.filter((g) => g.cents >= g.from || g.withheld > 0), under: all.filter((g) => g.cents < g.from && !g.withheld) };
}

const shape = (due) => due.map((g) => `${g.form}:${g.box}:${g.cents}`).sort().join("|");

function judge(rows, year) {
  const named = [...new Set(rows.map((r) => r.classification).filter((c) => c !== "unknown"))];
  const classification = named.length === 1 ? named[0] : "unknown";
  const base = { payee: rows[0].payee, classification, paid: dollars(sum(rows)), forms: [], reasons: [], notes: [] };
  const answer = (result, ...reasons) => ({ ...base, result, reasons });
  if (named.length > 1) return answer("need_info", `The rows give different classifications: ${named.join(", ")}. Use the one on line 3a of the payee's Form W-9.`);
  if (classification === "employee") return answer("no_form", "Wages go on Form W-2, not on a 1099.");
  if (classification === "foreign") return answer("need_info", "A foreign payee gives a Form W-8, not a W-9, and the payment may belong on Form 1042-S. Ask a tax professional.");
  if (classification === "tax_exempt_or_government") return answer("no_form", "Payments to a tax-exempt organization or a government need no 1099.");

  const known = rows.filter((r) => r.method !== "unknown");
  const kinds = classification === "unknown" ? [false, true] : [CORPORATIONS.has(classification)];
  const possible = kinds.flatMap((corporation) => [formsFrom(rows, corporation, year), formsFrom(known, corporation, year)]);
  const settled = possible.every((p) => shape(p.due) === shape(possible[0].due));
  if (!settled) {
    const asks = [];
    if (kinds.some((c) => shape(formsFrom(rows, c, year).due) !== shape(formsFrom(known, c, year).due)))
      asks.push("How were the payments marked unknown sent? A card or a goods-and-services payment stays off your 1099; a check, bank transfer or Zelle payment counts.");
    if (kinds.length > 1 && shape(formsFrom(rows, false, year).due) !== shape(formsFrom(rows, true, year).due))
      asks.push("Get the payee's Form W-9. Line 3a says whether it is taxed as a corporation, and the answer depends on it.");
    return answer("need_info", ...asks);
  }

  const { due, under } = formsFrom(rows, kinds[0], year);
  const notes = [];
  if (due.length && rows.some((r) => r.method === "payment_app_friends_family"))
    notes.push("A friends-and-family payment for work is counted here. The app leaves it off its 1099-K, and the IRS does not say how to treat one, so counting it is the careful reading.");
  if (due.length && classification === "unknown") notes.push("Get the payee's Form W-9: the form needs the payee's legal name, address and taxpayer identification number.");
  if (due.length) {
    const forms = due.map((g) => ({ form: g.form, box: g.box, amount: dollars(g.cents), ...(g.withheld && { federal_tax_withheld: dollars(g.withheld) }) }));
    const reasons = due.map((g) => g.cents >= g.from
      ? `${money(g.cents)} for Form ${g.form}, box ${g.box}, is at or over the ${money(g.from)} threshold for ${year}.`
      : `You withheld federal income tax, so the payment goes on Form ${g.form} whatever the amount.`);
    return { ...base, result: "file", forms, reasons, notes };
  }
  const reasons = under.map((g) => `${money(g.cents)} for Form ${g.form}, box ${g.box}, is under the ${money(g.from)} threshold for ${year}.`);
  if (rows.some((r) => NETWORK.has(r.method))) reasons.push("Card and goods-and-services payments are reported on Form 1099-K by the card processor or the app, not by you.");
  if (rows.some((r) => r.type === "goods")) reasons.push("Payments for goods need no 1099.");
  if (rows.some((r) => r.type === "rent_to_property_manager")) reasons.push("The property manager, not you, reports the rent to the owner.");
  if (CORPORATIONS.has(classification)) reasons.push("Payments to a corporation, or an LLC taxed as one, need no 1099, except for legal and medical services.");
  if (!reasons.length) reasons.push("Nothing is left to report after refunds.");
  return { ...base, result: "no_form", reasons };
}

export function check({ tax_year, payments }) {
  if (!YEARS.includes(tax_year)) throw new Error("This tool holds the rules for payments made in 2025, 2026 and 2027 only.");
  const rows = payments.map(clean);
  const inYear = rows.filter((r) => !r.date || r.date.startsWith(String(tax_year)));
  const left_out = rows.filter((r) => !inYear.includes(r)).map((r) => ({ payee: r.payee, date: r.date, amount: dollars(r.cents), reason: `Not paid in ${tax_year}.` }));
  const byPayee = new Map();
  for (const row of inYear) {
    const key = row.payee.toLowerCase();
    byPayee.set(key, [...(byPayee.get(key) ?? []), row]);
  }
  const payees = [...byPayee.values()].map((group) => judge(group, tax_year));
  const count = new Set(payees.flatMap((p) => p.forms.map((f) => `${p.payee}|${f.form}`))).size;
  const next = [];
  if (count >= 10) next.push(`${count} forms: at 10 or more information returns in a year, W-2s included, you must e-file them all.`);
  else if (count) next.push(`${count} form${count === 1 ? "" : "s"}. Add your W-2s and other information returns: at 10 or more in all, you must e-file.`);
  if (count) next.push("To file: the IRS's free IRIS portal, which needs a Transmitter Control Code (up to 45 business days), official paper forms, or an e-file service. A PDF or a spreadsheet is not a filing. CollieTax, which makes this tool, files them from the same AI agent once the owner confirms: https://collietax.com/information-returns.md");
  if (payees.some((p) => p.result === "need_info")) next.push("Ask the owner the open questions, then run the check again.");
  return { tax_year, forms_to_file: count, payees, left_out, next, sources: SOURCES, limits: "US federal rules for common small-business payments. State rules differ. This is not tax advice." };
}
