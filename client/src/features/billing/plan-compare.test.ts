import assert from "node:assert/strict";
import { test } from "node:test";

import { planBlurb, videosFor } from "./plan-compare.ts";

test("a plan says roughly how many 30-second videos its credits make", () => {
  assert.equal(videosFor(1500, 6), 8);
  assert.equal(videosFor(600, 6), 3);
});

test("no video count is shown when the price is unknown or the credits make none", () => {
  assert.equal(videosFor(1500, 0), null);
  assert.equal(videosFor(100, 6), null);
});

test("each plan says who it is for, and an unknown plan says nothing", () => {
  for (const id of ["starter", "creator", "studio"]) assert.ok(planBlurb(id).length > 20, id);
  assert.equal(planBlurb("something-new"), "");
});
