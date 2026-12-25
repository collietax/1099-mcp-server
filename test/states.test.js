import { test } from "node:test";
import assert from "node:assert/strict";
import { stateRule } from "../src/states.js";

test("misses a state, or mixes Virginia with West Virginia", () => {
  assert.equal(stateRule("ohio").state, "Ohio");
  assert.equal(stateRule("VA").state, "Virginia");
  assert.match(stateRule("wv").sources[0].url, /wv\.gov/);
  assert.ok(stateRule("Virginia").sources.every((s) => /virginia\.gov/.test(s.url)));
  assert.equal(stateRule("Washington, D.C.").state, "District of Columbia");
  assert.equal(stateRule("Washington").state, "Washington");
});
test("answers for a place it does not hold", () => assert.throws(() => stateRule("Guam"), /50 states/));
test("gives a rule with no source or no date", () => {
  const codes = "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");
  assert.equal(new Set(codes.map((c) => stateRule(c).state)).size, 51);
  for (const c of codes) assert.ok(stateRule(c).sources.length && stateRule(c).read_on, c);
});
