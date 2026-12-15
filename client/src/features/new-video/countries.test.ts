import assert from "node:assert/strict";
import { test } from "node:test";

import { countryCode, TARGET_COUNTRIES } from "./countries.ts";

test("every listed country turns into the code TikTok searches from", () => {
  for (const name of TARGET_COUNTRIES) {
    if (name === "Worldwide" || name === "Other") continue;
    assert.match(countryCode(name), /^[A-Z]{2}$/u, name);
  }
  assert.equal(countryCode("Nigeria"), "NG");
  assert.equal(countryCode(" united kingdom "), "GB");
});

test("Worldwide and unknown names search from nowhere in particular", () => {
  assert.equal(countryCode("Worldwide"), "");
  assert.equal(countryCode("Atlantis"), "");
});
