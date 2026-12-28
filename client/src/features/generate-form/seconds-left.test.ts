import assert from "node:assert/strict";
import { test } from "node:test";

import { outcomeUnknown, videosPaused } from "./attempt.ts";
import { secondsLeft } from "./seconds-left.ts";

const parts = [
  { key: "a", seconds: 5, state: "pending", talk: true, spoken: true },
  { key: "b", seconds: 6, state: "pending" },
  { key: "c", seconds: 4, state: "pending", talk: true },
  { key: "own", seconds: 9, state: "completed", mediaId: "m" },
];

test("a first clip tells the server how much of the video comes after it", () => {
  assert.deepEqual(secondsLeft(parts, "a"), { clipSeconds: 6, talkSeconds: 4 });
});

test("a voice made before its clip leaves the clip still to be paid for", () => {
  assert.deepEqual(secondsLeft(parts), { clipSeconds: 11, talkSeconds: 4 });
});

test("a video refused because none can be finished is a clear no, not a maybe", () => {
  assert.equal(videosPaused("videos_paused"), true);
  assert.equal(outcomeUnknown("videos_paused"), false);
  assert.equal(videosPaused("unavailable"), false);
});
