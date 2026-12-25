import assert from "node:assert/strict";
import { test } from "node:test";

import { freshness, justSent, LINK_LIFE_MS, RENEW_AFTER_MS } from "./freshness.ts";

test("saved files are read again before their links stop working, and never shown after", () => {
  assert.equal(freshness(0, RENEW_AFTER_MS - 1), "fresh");
  assert.equal(freshness(0, RENEW_AFTER_MS), "renew");
  assert.equal(freshness(0, LINK_LIFE_MS), "expired");
  assert.ok(RENEW_AFTER_MS < LINK_LIFE_MS);
});

test("files sent with a page are not used once the page is old", () => {
  assert.equal(justSent(1_000, 2_000), true);
  assert.equal(justSent(0, 61_000), false);
});
