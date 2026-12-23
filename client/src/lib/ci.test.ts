import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const deploy = readFileSync(new URL("../../../.github/workflows/deploy.yml", import.meta.url), "utf8");

test("CI runs the Go database tests instead of skipping them", () => {
  const step = /TEST_DATABASE_URL:\s*(\S+)\s*\n\s*run:\s*go test[^\n]*/u.exec(deploy);
  assert.ok(step, "the go test step in deploy.yml must set TEST_DATABASE_URL, or every ledger and payment test is skipped");
  assert.match(step[1] ?? "", /\/\w+_test(\?|$)/u, "the test database name must end in _test");
  assert.match(step[0], /-p 1/u, "database tests share one database, so packages must run one at a time");
  assert.match(deploy, /services:\s*\n\s*postgres:/u, "the server job needs a Postgres service");
});
