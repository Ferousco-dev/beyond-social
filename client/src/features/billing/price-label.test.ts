import assert from "node:assert/strict";
import { test } from "node:test";

import { priceLabel } from "./price-label.ts";

test("a paid button says what it costs", () => {
  assert.equal(priceLabel("Generate captions", 10), "Generate captions · 10 credits");
  assert.equal(priceLabel("Send", 1), "Send · 1 credit");
  assert.equal(priceLabel("Make", 1200), "Make · 1,200 credits");
});
