import assert from "node:assert/strict";
import { test } from "node:test";

import { justFinished, lookEvery, rowStatuses } from "./generating.ts";

const a = "00000000-0000-4000-8000-00000000000a";
const b = "00000000-0000-4000-8000-00000000000b";

test("a project being made shows its progress, and a finished one its tick", () => {
  const rows = rowStatuses([
    { project_id: a, state: "running", progress: 40 },
    { project_id: b, state: "completed", progress: 100 },
  ]);
  assert.deepEqual(rows.get(a), { kind: "generating", progress: 40 });
  assert.deepEqual(rows.get(b), { kind: "done" });
});

test("a paused video still shows as being made, and a failed one shows nothing", () => {
  const rows = rowStatuses([
    { project_id: a, state: "paused", progress: 20 },
    { project_id: b, state: "failed", progress: 50 },
  ]);
  assert.equal(rows.get(a)?.kind, "generating");
  assert.equal(rows.has(b), false);
});

test("the newest video of a project wins over an older one", () => {
  const rows = rowStatuses([
    { project_id: a, state: "running", progress: 10 },
    { project_id: a, state: "completed", progress: 100 },
  ]);
  assert.equal(rows.get(a)?.kind, "generating");
});

test("the chime plays only for a video seen being made that is now finished", () => {
  const before = rowStatuses([{ project_id: a, state: "running", progress: 90 }]);
  const after = rowStatuses([
    { project_id: a, state: "completed", progress: 100 },
    { project_id: b, state: "completed", progress: 100 },
  ]);
  assert.deepEqual(justFinished(before, after), [a]);
  assert.deepEqual(justFinished(after, after), []);
});

test("the list is checked often only while something is being made", () => {
  assert.equal(lookEvery(rowStatuses([{ project_id: a, state: "running", progress: 1 }])), 5_000);
  assert.equal(lookEvery(rowStatuses([{ project_id: a, state: "completed", progress: 100 }])), 60_000);
});
