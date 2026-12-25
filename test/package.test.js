import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";

test("leaves out of the installed package a file that the code reads", () => {
  const [{ files }] = JSON.parse(execFileSync("npm", ["pack", "--dry-run", "--json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
  const packed = new Set(files.map((f) => f.path));
  for (const dir of ["bin", "data", "src"]) for (const name of readdirSync(dir)) assert.ok(packed.has(`${dir}/${name}`), `${dir}/${name}`);
});
