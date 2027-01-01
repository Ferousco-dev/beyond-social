import assert from "node:assert/strict";
import { test } from "node:test";

import { entryName } from "./entry-name.ts";

test("credits that were spent say what on", () => {
  assert.equal(entryName("reserve", "week_plan"), "Plan my week");
  assert.equal(entryName("reserve", "something_new"), "Used");
  assert.equal(entryName("refund", "job failed"), "Refunded");
});
