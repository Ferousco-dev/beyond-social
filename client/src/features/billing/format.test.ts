import assert from "node:assert/strict";
import { test } from "node:test";

import { formatPrice, isPaidPlan, perCredit, planLabel } from "./format.ts";

test("Singapore prices read S$ and drop cents when whole", () => {
  assert.equal(formatPrice(12900, "sgd"), "S$129");
  assert.equal(formatPrice(142800, "sgd"), "S$1,428");
  assert.equal(formatPrice(11900 + 50, "sgd"), "S$119.50");
  assert.equal(perCredit(4900, 200, "sgd"), "S$0.245");
});

test("every plan but Free counts as paid", () => {
  assert.equal(isPaidPlan("free"), false);
  assert.equal(isPaidPlan("starter"), true);
  assert.equal(isPaidPlan("pro"), true);
  assert.equal(planLabel("creator"), "Creator");
  assert.equal(planLabel("free"), "Free");
});
