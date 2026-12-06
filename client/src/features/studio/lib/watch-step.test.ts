import assert from "node:assert/strict";
import { test } from "node:test";

import { watchStep } from "./watch-step.ts";

test("a check that could not reach the server keeps watching; it is not a failed video", () => {
  assert.equal(watchStep("error"), "keep-watching");
});

test("a video the provider failed is failed", () => {
  assert.equal(watchStep("failed"), "failed");
});

test("a finished video is brought in, and a running one is watched", () => {
  assert.equal(watchStep("done"), "bring-in");
  assert.equal(watchStep("working"), "keep-watching");
});
