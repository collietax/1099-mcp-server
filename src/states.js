import { readFileSync } from "node:fs";

const { payments_made_in, read_on, states } = JSON.parse(readFileSync(new URL("../data/states-2026.json", import.meta.url), "utf8"));
const CODES = "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");

export function stateRule(name) {
  const asked = name.trim().toLowerCase().replace(/[.,]/g, "");
  const wanted = ["washington dc", "dc"].includes(asked) ? "district of columbia" : asked;
  const found = states.find((s, i) => s.state.toLowerCase() === wanted || CODES[i].toLowerCase() === wanted);
  if (!found) throw new Error(`"${name}" is not one of the 50 states or DC. Give the state's name or two-letter code.`);
  return { payments_made_in, read_on, ...found, note: "on_irs_forwarding_list: the IRS sends the state a copy of a form e-filed under its Combined Federal/State Filing Program. Check the source before you rely on a rule: states change them." };
}
