import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const workflow = readFileSync(new URL("../../../.github/workflows/deploy.yml", import.meta.url), "utf8");

function job(name) {
  const start = workflow.indexOf(`\n  ${name}:\n`);
  assert.notEqual(start, -1, `${name} job exists`);
  const next = workflow.slice(start + 1).search(/\n {2}[a-z][a-z-]*:\n/u);
  return next === -1 ? workflow.slice(start) : workflow.slice(start, start + 1 + next);
}

test("end to end runs on every pull request", () => {
  assert.match(job("e2e"), /if: github\.event_name == 'pull_request' \|\|/u);
});

test("the checks run on every pull request and when a full deploy is asked for", () => {
  for (const name of ["server", "client"]) {
    assert.ok(job(name).includes("if: github.event_name == 'pull_request' || (github.event_name == 'workflow_dispatch' && inputs.full)"), name);
  }
});

test("a deploy goes out only from main and never past a failed malware scan", () => {
  for (const name of ["deploy-api", "deploy-web"]) {
    const text = job(name);
    assert.ok(text.includes("needs.malware-scan.result == 'success'"), `${name} needs the malware scan`);
    assert.ok(text.includes("github.ref == 'refs/heads/main'"), `${name} only from main`);
  }
  assert.ok(job("deploy-api").includes("needs.backup-before-database-change.result == 'success'"), "a database change waits for its copy");
});

test("a deploy that asked for every check does not go out without them, and one that ran a check never ignores its failure", () => {
  for (const name of ["deploy-api", "deploy-web"]) {
    for (const check of ["server", "client", "e2e"]) {
      assert.ok(job(name).includes(`(needs.${check}.result == 'success' || (needs.${check}.result == 'skipped' && !inputs.full))`), `${name} and ${check}`);
    }
  }
});

test("a deploy says so when the checks did not run", () => {
  assert.match(job("deploy-api"), /if: needs\.server\.result == 'skipped' \|\| needs\.client\.result == 'skipped' \|\| needs\.e2e\.result == 'skipped'\n\s+run: \|\n\s+echo "### :warning: The checks and end-to-end tests did not run/u);
});
