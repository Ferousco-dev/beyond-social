import assert from "node:assert/strict";
import { test } from "node:test";

import { mayStartTour } from "./start-gate.ts";

test("the tour opens only promptly and before the person starts using the page", () => {
  assert.equal(mayStartTour(500, false), true);
  assert.equal(mayStartTour(10_000, false), false);
  assert.equal(mayStartTour(500, true), false);
});
