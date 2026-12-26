import assert from "node:assert/strict";
import { test } from "node:test";

import { inTurns } from "./in-turns.ts";

test("every job runs, in order, and never more than the limit at once", async () => {
  const started: number[] = [];
  let running = 0;
  let most = 0;
  await inTurns([1, 2, 3, 4, 5], 2, async (item) => {
    started.push(item);
    running += 1;
    most = Math.max(most, running);
    await new Promise((done) => setTimeout(done, 1));
    running -= 1;
  });
  assert.deepEqual(started, [1, 2, 3, 4, 5]);
  assert.equal(most, 2);
});
