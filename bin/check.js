#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { parsePayments } from "../src/csv.js";
import { check } from "../src/rules.js";

const USAGE = "Usage: check-1099 payments.csv [--year 2026] [--json]";
try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { year: { type: "string", default: "2026" }, json: { type: "boolean", default: false }, help: { type: "boolean", default: false } } });
  if (values.help) console.log(USAGE);
  else {
    if (positionals.length !== 1) throw new Error(USAGE);
    const result = check({ tax_year: Number(values.year), payments: parsePayments(readFileSync(positionals[0], "utf8")) });
    if (values.json) console.log(JSON.stringify(result, null, 2));
    else {
      const label = { file: "FILE", need_info: "ASK", no_form: "NONE" };
      for (const kind of Object.keys(label))
        for (const p of result.payees.filter((x) => x.result === kind)) {
          const forms = p.forms.map((f) => `${f.form} box ${f.box} $${f.amount.toFixed(2)}`).join("; ");
          console.log(`${label[kind].padEnd(5)} ${p.payee}${forms ? `: ${forms}` : ""}`);
          for (const line of [...p.reasons, ...p.notes]) console.log(`      ${line}`);
        }
      for (const row of result.left_out) console.log(`LEFT OUT ${row.payee} $${row.amount.toFixed(2)} on ${row.date}. ${row.reason}`);
      for (const line of result.next) console.log(`\n${line}`);
      console.log(`\n${result.limits}`);
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
