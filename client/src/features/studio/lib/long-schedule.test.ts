import assert from "node:assert/strict";
import { test } from "node:test";

import type { LongPart } from "../core/types.ts";
import { allReady, firstGap, partReady, slotStarts, stopsAt, takeSeconds } from "./long-schedule.ts";

const part = (state: LongPart["state"], extra: Partial<LongPart> = {}): LongPart => ({ key: "00000000-0000-4000-8000-000000000000", prompt: "x", seconds: 10, state, ...extra });

test("the video is joined only when every clip is in", () => {
  assert.equal(allReady([part("completed", { mediaId: "a" }), part("running")]), false);
  assert.equal(allReady([part("completed", { mediaId: "a" }), part("completed", { mediaId: "b" })]), true);
  assert.equal(allReady([]), false);
});

test("a part with words over pictures is ready only once its clip and its voice are both in", () => {
  const over = part("running", { says: "We use local flour.", talk: false, voiceJobId: "v", jobId: "j", mediaId: "m" });
  assert.equal(partReady(over), false);
  assert.equal(allReady([over]), false);
  assert.equal(partReady({ ...over, voiceMediaId: "vm" }), true);
  assert.equal(partReady(part("completed", { says: "Hi", talk: true, mediaId: "m" })), true);
});

test("a part's slot starts after every part before it", () => {
  assert.deepEqual(slotStarts([10, 15, 15], 4), [4, 14, 29]);
});

test("playback stops at the first part that is not in yet, and says which one", () => {
  const parts = [part("completed", { mediaId: "a", seconds: 10 }), part("running", { seconds: 15 }), part("completed", { mediaId: "c", seconds: 15 })];
  assert.deepEqual(firstGap(parts, 4), { part: 2, start: 14 });
  assert.equal(firstGap([part("completed", { mediaId: "a" })], 0), null);
  assert.equal(firstGap(parts, undefined), null);
});

test("playing stops on reaching the gap, but not when it starts inside it or past it", () => {
  const gap = { part: 2, start: 14 };
  assert.equal(stopsAt(gap, 13.9, 14.1), 14);
  assert.equal(stopsAt(gap, 14.5, 14.6), null);
  assert.equal(stopsAt(gap, 10, 11), null);
  assert.equal(stopsAt(null, 13.9, 14.1), null);
});

test("a part riding on an earlier voice take is ready with its clip alone", () => {
  assert.equal(partReady(part("completed", { mediaId: "a", says: "Come by.", inTake: true })), true);
  assert.equal(partReady(part("completed", { mediaId: "a", says: "Come by." })), false);
});

test("one voice take runs across every part that rides on it", () => {
  const parts = [
    part("completed", { says: "Meet Ada.", seconds: 5 }),
    part("completed", { says: "She bakes.", seconds: 7, inTake: true }),
    part("completed", { says: "Come by.", seconds: 4, inTake: true }),
    part("completed", { says: "Hello.", seconds: 6, talk: true }),
  ];
  assert.equal(takeSeconds(parts, 0), 16);
  assert.equal(takeSeconds(parts, 3), 6);
  assert.equal(takeSeconds(parts, 9), 0);
});
