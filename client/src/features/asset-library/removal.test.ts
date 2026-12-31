import assert from "node:assert/strict";
import { test } from "node:test";

import { removal } from "./removal.ts";

const files = ["a", "b", "c"].map((id) => ({ id, label: id }));

test("a delete that half fails puts back only what is still there", async () => {
  const back: string[] = [];
  const job = removal(files, 3, async (file) => file.id !== "b", (put) => back.push(...put.map((file) => file.id)));
  assert.equal(await job.commit(), "“b” could not be deleted, so it was put back.");
  job.onUndo();
  assert.deepEqual(back, ["b"]);
});

test("undo before the delete puts everything back, and a lost connection counts as not deleted", async () => {
  const back: string[] = [];
  const job = removal(files, 3, () => Promise.reject(new Error("offline")), (put) => back.push(...put.map((file) => file.id)));
  job.onUndo();
  assert.deepEqual(back, ["a", "b", "c"]);
  assert.equal(await job.commit(), "3 files could not be deleted, so they were put back.");
});

test("a file listed twice is deleted once, so nothing is wrongly reported as left behind", async () => {
  const asked: string[] = [];
  const job = removal([files[0]!, files[1]!, files[0]!], 2, async (file) => !asked.includes(file.id) && asked.push(file.id) > 0, () => undefined);
  assert.equal(await job.commit(), null);
  assert.deepEqual(asked, ["a", "b"]);
});
