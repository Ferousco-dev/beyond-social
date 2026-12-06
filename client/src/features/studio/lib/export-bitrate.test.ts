import assert from "node:assert/strict";
import { test } from "node:test";

import { BEST_VIDEO_BITRATE, exportBitrate, UPLOAD_LIMIT_BYTES } from "./export-bitrate.ts";

const AUDIO = 128_000;
const bytes = (seconds: number, video: number): number => ((video + AUDIO) * seconds) / 8;

test("a short video keeps the best picture", () => {
  assert.equal(exportBitrate(30, AUDIO).video, BEST_VIDEO_BITRATE);
});

test("a three minute video still fits under the upload limit", () => {
  for (const seconds of [90, 120, 180, 300]) {
    const { video, fits } = exportBitrate(seconds, AUDIO);
    assert.ok(fits, `${seconds}s should fit`);
    assert.ok(bytes(seconds, video) < UPLOAD_LIMIT_BYTES, `${seconds}s came to ${Math.round(bytes(seconds, video) / 1e6)} MB`);
  }
});

test("a video too long to fit at a decent picture says so", () => {
  assert.equal(exportBitrate(900, AUDIO).fits, false);
});
