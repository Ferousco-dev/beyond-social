import assert from "node:assert/strict";
import test from "node:test";

import { uploadLimitMs } from "./upload-limit.ts";

const MB = 1024 * 1024;

test("a 100 MB video gets long enough to upload on a slow connection", () => {
  const slowSeconds = (100 * MB) / 125_000;
  assert.ok(uploadLimitMs(100 * MB) >= slowSeconds * 1000);
});

test("a small photo still stops spinning after three minutes", () => {
  assert.equal(uploadLimitMs(2 * MB), 3 * 60 * 1000);
});
