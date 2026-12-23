import assert from "node:assert/strict";
import test from "node:test";

import { unreachableMessage } from "./unreachable.ts";

test("a slow answer is called slow, not a problem with the person's internet", () => {
  for (const error of [new DOMException("timed out", "TimeoutError"), new DOMException("aborted", "AbortError")]) {
    const message = unreachableMessage(error);
    assert.match(message, /longer than usual/u);
    assert.doesNotMatch(message, /internet/iu);
  }
});

test("our API being unreachable never blames the person's internet either", () => {
  assert.doesNotMatch(unreachableMessage(new TypeError("fetch failed")), /internet/iu);
});
