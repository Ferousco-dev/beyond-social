import assert from "node:assert/strict";
import { test } from "node:test";

import { attemptFor, outcomeUnknown } from "./attempt.ts";

const keys = (): (() => string) => {
  let n = 0;
  return () => `key-${++n}`;
};

test("pressing Generate again for the same video reuses its key, so it is never paid for twice", () => {
  const next = keys();
  const first = attemptFor(null, { objective: "Sell shoes", seconds: 10 }, next);
  const again = attemptFor(first, { seconds: 10, objective: "Sell shoes" }, next);
  assert.equal(again.key, first.key);
});

test("a changed video is a new purchase with a new key", () => {
  const next = keys();
  const first = attemptFor(null, { objective: "Sell shoes", seconds: 10 }, next);
  const changed = attemptFor(first, { objective: "Sell shoes", seconds: 15 }, next);
  assert.notEqual(changed.key, first.key);
});

test("a server that never answered may still have started the video; a clear refusal did not", () => {
  assert.equal(outcomeUnknown("unavailable"), true);
  assert.equal(outcomeUnknown("bad_response"), true);
  assert.equal(outcomeUnknown("insufficient_credits"), false);
  assert.equal(outcomeUnknown(undefined), false);
});
