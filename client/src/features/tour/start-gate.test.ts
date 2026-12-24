import assert from "node:assert/strict";
import { test } from "node:test";

import { mayStartTour, sendsToStart } from "./start-gate.ts";

test("the tour opens only promptly and before the person starts using the page", () => {
  assert.equal(mayStartTour(500, false), true);
  assert.equal(mayStartTour(10_000, false), false);
  assert.equal(mayStartTour(500, true), false);
});

test("a new person is taken to where the tour starts once, and never pulled back", () => {
  const fresh = { step: 0, done: false };
  assert.equal(sendsToStart(fresh, "/dashboard/new", "/dashboard/assets", false), true);
  assert.equal(sendsToStart(fresh, "/dashboard/new", "/dashboard/assets", true), false);
  assert.equal(sendsToStart(fresh, "/dashboard/projects", "/dashboard/assets", false), false);
  assert.equal(sendsToStart({ step: 2, done: false }, "/dashboard/new", "/dashboard/assets", false), false);
  assert.equal(sendsToStart({ step: 0, done: true }, "/dashboard/new", "/dashboard/assets", false), false);
  assert.equal(sendsToStart(fresh, "/dashboard/new", "/dashboard/new", false), false);
});
