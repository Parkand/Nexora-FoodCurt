import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";

function run(args) {
  const result = spawnSync(process.execPath, args, {
    stdio: "inherit",
    env: process.env,
  });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(`command failed with exit code ${result.status}`);
}

run(["node_modules/typescript/bin/tsc", "--noEmit"]);

const tests = readdirSync("tests")
  .filter((name) => name.endsWith(".test.ts"))
  .sort();
for (const test of tests) {
  console.log(`\n> ${test}`);
  run(["--import", "tsx", `tests/${test}`]);
}
console.log(`\nAll ${tests.length} test files passed.`);
