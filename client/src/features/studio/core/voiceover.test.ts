import assert from "node:assert/strict";
import { test } from "node:test";

import { voiceChars, voiceLabel, voiceUnits } from "./voiceover.ts";

test("a voiceover is priced per 1,000 characters started, like the server", () => {
  assert.equal(voiceUnits("Hello"), 1);
  assert.equal(voiceUnits("a".repeat(1000)), 1);
  assert.equal(voiceUnits("a".repeat(1001)), 2);
  assert.equal(voiceUnits("  "), 1, "an empty box never shows a zero price");
});

test("characters are counted as letters, not bytes", () => {
  assert.equal(voiceChars("é".repeat(10)), 10);
  assert.equal(voiceChars("  hi  "), 2);
});

test("a voiceover is named by its first words", () => {
  assert.equal(voiceLabel("Welcome to the new shop"), "Voiceover: Welcome to the new shop");
  assert.equal(voiceLabel("one two three four five six seven"), "Voiceover: one two three four five six…");
});
