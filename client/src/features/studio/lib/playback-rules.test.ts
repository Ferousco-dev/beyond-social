import assert from "node:assert/strict";
import { test } from "node:test";

import { driftAllowed, holdsClock } from "./playback-rules.ts";

const loading = { hasSource: true, seeking: false, readyState: 2, failed: false } as const;

test("music still loading never pauses the clock, so it does not stutter", () => {
  assert.equal(holdsClock({ kind: "audio", ...loading }), false);
});

test("a video with no picture yet still holds the clock", () => {
  assert.equal(holdsClock({ kind: "video", ...loading }), true);
  assert.equal(holdsClock({ kind: "video", ...loading, readyState: 4 }), false);
});

test("sound gets more room to drift than picture before it is moved", () => {
  assert.ok(driftAllowed("audio") > driftAllowed("video"));
});
