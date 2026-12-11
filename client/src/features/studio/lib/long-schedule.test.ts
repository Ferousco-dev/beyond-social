import assert from "node:assert/strict";
import { test } from "node:test";

import type { LongPart } from "../core/types.ts";
import { allReady, firstGap, firstStep, partReady, partsToStart, slotStarts, stalled, stopsAt, watching, whenStartRefused } from "./long-schedule.ts";

const part = (state: LongPart["state"], extra: Partial<LongPart> = {}): LongPart => ({ key: "00000000-0000-4000-8000-000000000000", prompt: "x", seconds: 10, state, ...extra });

test("at most three clips render at once, started in order", () => {
  const parts = [part("pending"), part("pending"), part("pending"), part("pending"), part("pending")];
  assert.deepEqual(partsToStart(parts), [0, 1, 2]);
});

test("a finished clip frees a slot for the next one", () => {
  const parts = [part("completed", { mediaId: "m" }), part("running"), part("running"), part("pending"), part("pending")];
  assert.deepEqual(partsToStart(parts), [3]);
});

test("clips rendering elsewhere count against the same limit", () => {
  assert.deepEqual(partsToStart([part("pending"), part("pending")], 2), [0]);
  assert.deepEqual(partsToStart([part("pending")], 3), []);
});

test("the video is joined only when every clip is in", () => {
  assert.equal(allReady([part("completed", { mediaId: "a" }), part("running")]), false);
  assert.equal(allReady([part("completed", { mediaId: "a" }), part("completed", { mediaId: "b" })]), true);
  assert.equal(allReady([]), false);
});

test("a failed clip with nothing else moving is a stall the person must fix", () => {
  assert.equal(stalled([part("failed"), part("completed", { mediaId: "a" })]), true);
  assert.equal(stalled([part("failed"), part("pending")]), false);
  assert.equal(stalled([part("completed", { mediaId: "a" })]), false);
});

test("a part refused because a usage limit is full waits for it to refill instead of failing", () => {
  assert.equal(whenStartRefused("usage_limit"), "wait");
  assert.equal(whenStartRefused("daily_limit"), "wait");
  assert.equal(whenStartRefused("too_many_requests"), "wait");
  assert.equal(whenStartRefused("insufficient_credits"), "fail");
  assert.equal(whenStartRefused(undefined), "fail");
});

test("a part said to the camera starts with its voice; words over pictures start voice and clip together; a silent part starts its clip", () => {
  assert.equal(firstStep(part("pending", { says: "Hi, I'm Ada.", talk: true })), "voice");
  assert.equal(firstStep(part("pending", { says: "We use local flour.", talk: false })), "voice-and-clip");
  assert.equal(firstStep(part("pending", { says: "" })), "clip");
  assert.equal(firstStep(part("pending")), "clip");
});

test("a talking part waits on its voice, then on its lip-synced clip", () => {
  const voicing = part("running", { says: "Hi", talk: true, voiceJobId: "v" });
  assert.deepEqual(watching(voicing), { voice: true, clip: false });
  assert.deepEqual(watching({ ...voicing, jobId: "j" }), { voice: false, clip: true });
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
