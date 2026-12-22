import assert from "node:assert/strict";
import test from "node:test";

import { isPassingReadFailure } from "./read-failure.ts";

test("a slow, sleeping or busy API does not end a wait", () => {
  for (const status of [408, 429, 500, 502, 503, 504]) {
    assert.equal(isPassingReadFailure(status), true, String(status));
  }
});

test("a real answer about the job still ends the wait", () => {
  for (const status of [400, 401, 403, 404, 409, 422]) {
    assert.equal(isPassingReadFailure(status), false, String(status));
  }
});
