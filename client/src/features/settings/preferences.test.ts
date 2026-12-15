import assert from "node:assert/strict";
import { test } from "node:test";

import { emailWhenReady } from "./preferences.ts";

function browserWith(stored: string | null): void {
  Object.assign(globalThis, { window: { localStorage: { getItem: () => stored } } });
}

test("the ready email is on for someone who never touched the switch", () => {
  browserWith(null);
  assert.equal(emailWhenReady(), true);
});

test("someone who turned the ready email off gets none, and on stays on", () => {
  browserWith("0");
  assert.equal(emailWhenReady(), false);
  browserWith("1");
  assert.equal(emailWhenReady(), true);
});
