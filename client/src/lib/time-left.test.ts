import assert from "node:assert/strict";
import { test } from "node:test";

import { easedPercent, elapsedSeconds, timeLeft, usualClipSeconds } from "./time-left.ts";

test("early on, the wait is the usual time for this kind of job", () => {
  assert.equal(timeLeft({ elapsedSeconds: 0, typicalSeconds: 150, reported: 0 }), "About 3 min left");
  assert.equal(timeLeft({ elapsedSeconds: 10, typicalSeconds: 40, reported: 0 }), "About 30 seconds left");
});

test("real progress from the job wins over the usual time", () => {
  assert.equal(timeLeft({ elapsedSeconds: 60, typicalSeconds: 600, reported: 50 }), "About 1 min left");
});

test("near the end it says so, and past the usual time it says it is still going", () => {
  assert.equal(timeLeft({ elapsedSeconds: 36, typicalSeconds: 40, reported: 0 }), "Almost done");
  assert.equal(timeLeft({ elapsedSeconds: 90, typicalSeconds: 40, reported: 0 }), "Taking a little longer than usual. You can leave this page.");
});

test("the bar moves forward but never claims to be finished", () => {
  assert.ok(easedPercent(0, 40) < easedPercent(20, 40));
  assert.ok(easedPercent(100_000, 40) < 100);
});

test("coming back to a job carries on from when it started, not from zero", () => {
  const startedAt = 1_000_000;
  assert.equal(elapsedSeconds({ startedAt, openedAt: startedAt + 90_000, now: startedAt + 95_000 }), 95);
  assert.equal(timeLeft({ elapsedSeconds: elapsedSeconds({ startedAt, openedAt: startedAt + 90_000, now: startedAt + 95_000 }), typicalSeconds: 150, reported: 0 }), "About 1 min left");
});

test("a job with no saved start, or one from the future, counts from when the page opened", () => {
  assert.equal(elapsedSeconds({ openedAt: 5_000, now: 9_000 }), 4);
  assert.equal(elapsedSeconds({ startedAt: 99_000, openedAt: 5_000, now: 9_000 }), 4);
});

test("a wait over ten minutes is never put in numbers, and says how the person will hear", () => {
  const remade = { elapsedSeconds: 24_000, typicalSeconds: 150, reported: 92 };
  assert.equal(timeLeft(remade), "This one takes a while. You can leave this page.");
  assert.equal(timeLeft({ ...remade, emailed: true }), "This one takes a while. We'll email you when it's ready.");
  assert.equal(timeLeft({ elapsedSeconds: 0, typicalSeconds: 1_800, reported: 0 }), "This one takes a while. You can leave this page.");
  assert.equal(timeLeft({ elapsedSeconds: 0, typicalSeconds: 600, reported: 0 }), "About 10 min left");
  assert.equal(timeLeft({ elapsedSeconds: 900, typicalSeconds: 600, reported: 0, emailed: true }), "Taking a little longer than usual. We'll email you when it's ready.");
});

test("a clip's wait is told by the clock, since its percent stands at 40 until it is done", () => {
  const clip = { typicalSeconds: usualClipSeconds(1), reported: 40, timed: true };
  assert.equal(timeLeft({ ...clip, elapsedSeconds: 0 }), "About 5 min left");
  assert.equal(timeLeft({ ...clip, elapsedSeconds: 60 }), "About 4 min left");
  assert.equal(usualClipSeconds(3), usualClipSeconds(1));
  assert.equal(usualClipSeconds(4), 2 * usualClipSeconds(1));
});
