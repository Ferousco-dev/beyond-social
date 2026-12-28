import assert from "node:assert/strict";
import { test } from "node:test";

import { INDUSTRIES } from "../auth/schemas.ts";
import { REAL_ESTATE, wordsFor } from "./words.ts";

test("only a property agent, or someone not asked yet, is spoken to about a property", () => {
  assert.equal(wordsFor("").one, "property");
  assert.equal(wordsFor(REAL_ESTATE).one, "property");
  for (const industry of [...INDUSTRIES.filter((name) => name !== REAL_ESTATE), "Car dealer"]) {
    const words = wordsFor(industry);
    const all = [words.one, words.many, words.mine, words.promise, words.sampleName, words.sampleNotes, words.sampleWish("it")].join(" ");
    assert.doesNotMatch(all, /propert|\bhome\b|\brooms?\b|MRT/iu, industry);
  }
});

test("every industry in the list has its own words, and one typed by hand gets the general ones", () => {
  const listed = INDUSTRIES.map((industry) => wordsFor(industry));
  assert.equal(new Set(listed).size, INDUSTRIES.length);
  assert.equal(wordsFor("Car dealer"), wordsFor("Other"));
});
