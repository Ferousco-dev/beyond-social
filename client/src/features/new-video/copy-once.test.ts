import assert from "node:assert/strict";
import { test } from "node:test";

import type { CopyStart } from "./copy-actions.ts";
import { copyOnce } from "./copy-once.ts";

const BUSY: CopyStart = { status: "error", message: "busy", busy: true };
const FAILED: CopyStart = { status: "error", message: "no" };
const noWait = async (): Promise<void> => undefined;

function answers(...list: CopyStart[]) {
  const asked: string[] = [];
  return { asked, start: async (url: string): Promise<CopyStart> => (asked.push(url), list.shift() ?? { status: "ok", jobId: `job-${asked.length}` }) };
}

test("the same video is fetched and paid for once, however often its card is pressed", async () => {
  const { asked, start } = answers();
  const copies = copyOnce(start, noWait);
  const [first, second] = await Promise.all([copies.get("a", () => true), copies.get("a", () => true)]);
  await copies.get("b", () => true);
  assert.deepEqual(await copies.get("a", () => true), first);
  assert.deepEqual(second, first);
  assert.deepEqual(asked, ["a", "b"]);
});

test("a third card waits its turn instead of losing its video", async () => {
  const { asked, start } = answers(BUSY, BUSY);
  assert.equal((await copyOnce(start, noWait).get("c", () => true)).status, "ok");
  assert.equal(asked.length, 3);
});

test("a video no longer wanted stops waiting and is not started", async () => {
  const { asked, start } = answers(BUSY);
  let wanted = true;
  const copies = copyOnce(start, async () => {
    wanted = false;
  });
  assert.equal((await copies.get("c", () => wanted)).status, "error");
  assert.equal(asked.length, 1);
});

test("a copy that failed is tried again on the next press", async () => {
  const { asked, start } = answers(FAILED);
  const copies = copyOnce(start, noWait);
  assert.equal((await copies.get("a", () => true)).status, "error");
  assert.equal((await copies.get("a", () => true)).status, "ok");
  copies.forget("a");
  await copies.get("a", () => true);
  assert.equal(asked.length, 3);
});
