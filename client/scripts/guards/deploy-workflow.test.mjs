import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const workflow = readFileSync(new URL("../../../.github/workflows/deploy.yml", import.meta.url), "utf8");

function job(name) {
  const start = workflow.indexOf(`\n  ${name}:\n`);
  assert.notEqual(start, -1, `${name} job exists`);
  const next = workflow.slice(start + 1).search(/\n {2}[a-z][a-z-]*:\n/u);
  return next === -1 ? workflow.slice(start) : workflow.slice(start, start + 1 + next);
}

const SERVER_CHECKED = "(needs.server.result == 'success' || (needs.server.result == 'skipped' && needs.server-changes.outputs.changed == 'false'))";

test("end to end runs on every pull request", () => {
  assert.match(job("e2e"), /if: >-\n\s+!cancelled\(\) &&\n\s+\(github\.event_name == 'pull_request' \|\|/u);
});

test("a deploy still waits for the server, web and malware checks", () => {
  for (const name of ["deploy-api", "deploy-web"]) {
    const text = job(name);
    for (const check of ["client", "malware-scan"]) assert.ok(text.includes(`needs.${check}.result == 'success'`), `${name} needs ${check}`);
    assert.ok(text.includes(SERVER_CHECKED), `${name} needs the server checks, or a plain "the server did not change"`);
    assert.equal(text.split("needs.server.result == 'skipped'").length - 1, name === "deploy-api" ? 2 : 1, `${name} lets a skipped server check through in one place only`);
    assert.ok(text.includes("github.ref == 'refs/heads/main'"), `${name} only from main`);
  }
});

test("a deploy that asked for end to end does not go out without it", () => {
  for (const name of ["deploy-api", "deploy-web"]) {
    assert.ok(job(name).includes("(needs.e2e.result == 'success' || (needs.e2e.result == 'skipped' && !inputs.full))"), name);
  }
});

test("a deploy says so when end to end did not run", () => {
  assert.match(job("deploy-api"), /if: needs\.e2e\.result == 'skipped'\n\s+run: \|\n\s+echo "### :warning: The end-to-end tests did not run/u);
});

test("the server checks are skipped only on a plain no, and run when the comparison fails", () => {
  const text = job("server");
  assert.ok(text.includes("needs: [server-changes]"));
  assert.ok(text.includes("if: ${{ !cancelled() && needs.server-changes.outputs.changed != 'false' }}"));
  assert.ok(job("e2e").includes(SERVER_CHECKED), "end to end does not run on a server that failed its checks");
});

test("a release is compared with the live API, never only with the commit before it", () => {
  const text = job("server-changes");
  assert.match(text, /\/ready/u);
  assert.ok(!text.includes("github.event.before"), "the commit before may never have gone live");
});

test("a deploy says so when the server checks did not run", () => {
  assert.match(job("deploy-api"), /if: needs\.server\.result == 'skipped'\n\s+run: \|\n\s+echo "### The server checks did not run/u);
});

const script = fileURLToPath(new URL("../../../server/scripts/server-changed.sh", import.meta.url));

function repository() {
  const dir = mkdtempSync(join(tmpdir(), "server-changed-"));
  const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
  const commit = (file, text) => {
    mkdirSync(join(dir, file, ".."), { recursive: true });
    writeFileSync(join(dir, file), text);
    git("add", "-A");
    git("-c", "user.name=t", "-c", "user.email=t@example.test", "commit", "-q", "-m", file);
    return git("rev-parse", "HEAD");
  };
  git("init", "-q");
  const asked = (base) => execFileSync(script, base === undefined ? [] : [base], { cwd: dir, encoding: "utf8" }).trim();
  return { dir, commit, asked };
}

test("a change to the web app alone does not ask for the server checks", () => {
  const { dir, commit, asked } = repository();
  try {
    const base = commit("server/main.go", "package main");
    commit("client/page.tsx", "export {}");
    commit("docs/PROGRESS.md", "notes");
    assert.equal(asked(base), "false");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a change to the server, the workflow or the Render settings asks for the server checks", () => {
  for (const file of ["server/internal/credits/ledger.go", "server/migrations/999_new.sql", "server/go.sum", ".github/workflows/deploy.yml", "render.yaml"]) {
    const { dir, commit, asked } = repository();
    try {
      const base = commit("client/page.tsx", "export {}");
      commit(file, "changed");
      commit("client/other.tsx", "export {}");
      assert.equal(asked(base), "true", file);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test("a server change that never went live is still checked after a later web change", () => {
  const { dir, commit, asked } = repository();
  try {
    const live = commit("server/main.go", "package main");
    commit("server/main.go", "package broken");
    const before = commit("client/page.tsx", "export {}");
    commit("client/page.tsx", "export default 1");
    assert.equal(asked(before), "false", "compared with the commit before, the server looks unchanged");
    assert.equal(asked(live), "true", "compared with what is live, it is not");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("with nothing to compare with, the server checks run", () => {
  const { dir, commit, asked } = repository();
  try {
    commit("client/page.tsx", "export {}");
    assert.equal(asked(undefined), "true");
    assert.equal(asked(""), "true");
    assert.equal(asked("0000000000000000000000000000000000000000"), "true");
    assert.equal(asked("not-a-commit"), "true");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
