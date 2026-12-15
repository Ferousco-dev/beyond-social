import assert from "node:assert/strict";
import { test } from "node:test";

import { replyRuns } from "./reply-runs.ts";

test("a reply that arrives after Stop is dropped", () => {
  const runs = replyRuns();
  const ticket = runs.start();
  assert.equal(runs.wanted(ticket), true);
  runs.stop();
  assert.equal(runs.wanted(ticket), false);
});

test("a new message after Stop is wanted, and the stopped one stays dropped", () => {
  const runs = replyRuns();
  const first = runs.start();
  runs.stop();
  const second = runs.start();
  assert.equal(runs.wanted(first), false);
  assert.equal(runs.wanted(second), true);
});
