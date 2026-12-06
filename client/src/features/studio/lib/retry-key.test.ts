import assert from "node:assert/strict";
import { test } from "node:test";

import { retryKey } from "./retry-key.ts";

test("two presses of Retry on the same failed video are one purchase", () => {
  assert.equal(retryKey("3f0c1a52-0000-4000-8000-000000000001"), retryKey("3f0c1a52-0000-4000-8000-000000000001"));
});

test("retrying a different failed video is a different purchase", () => {
  assert.notEqual(retryKey("3f0c1a52-0000-4000-8000-000000000001"), retryKey("3f0c1a52-0000-4000-8000-000000000002"));
});

test("the key is a length the server accepts", () => {
  assert.ok(retryKey("3f0c1a52-0000-4000-8000-000000000001").length >= 8);
  assert.ok(retryKey("3f0c1a52-0000-4000-8000-000000000001").length <= 128);
});

test("after a clear refusal the next press is a new purchase", () => {
  assert.notEqual(retryKey("3f0c1a52-0000-4000-8000-000000000001", 0), retryKey("3f0c1a52-0000-4000-8000-000000000001", 1));
});
