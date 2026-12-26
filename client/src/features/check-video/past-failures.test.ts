import assert from "node:assert/strict";
import { test } from "node:test";

import { startPastFailures } from "./past-failures.ts";

test("a saved video that was watched is never paid for again, and one that failed can be tried again", async () => {
  const jobs = new Map([["saved", { id: "one", state: "completed" }], ["broken", { id: "two", state: "failed" }]]);
  const asked: string[] = [];
  const start = async (key: string) => {
    asked.push(key);
    return { status: "ok", job: jobs.get(key) ?? { id: "new", state: "queued" } };
  };
  assert.equal((await startPastFailures("saved", start)).job.id, "one");
  assert.deepEqual(asked, ["saved"]);
  assert.equal((await startPastFailures("broken", start)).job.state, "queued");
  assert.deepEqual(asked.slice(1), ["broken", "broken:two"]);
});
