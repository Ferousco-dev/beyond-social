import assert from "node:assert/strict";
import { test } from "node:test";

import { wordsIn } from "../generate-form/words-in.ts";
import { languageFor, languageRule } from "./language.ts";
import { tooLong } from "./lines.ts";

test("a video is in English unless its idea is written in another language", () => {
  assert.equal(languageFor("Chinese", "Show my condo in Sengkang"), "English");
  assert.equal(languageFor("Mandarin Chinese", "介绍盛港的公寓"), "Chinese");
  assert.equal(languageFor("", "Show my condo"), "English");
  assert.equal(languageFor("Spanish", "Muestra mi piso"), "Spanish");
  assert.match(languageRule(""), /in English/u);
});

test("Chinese words are counted by their characters, so a line cannot hold more than can be said", () => {
  assert.equal(wordsIn("这里是客厅，采光很好。"), 5);
  assert.equal(wordsIn("Here is the kitchen."), 4);
  assert.equal(tooLong({ says: "这里是客厅，采光很好。", seconds: 4, talk: true }), null);
  assert.notEqual(tooLong({ says: "这里是客厅，采光很好。".repeat(5), seconds: 4, talk: true }), null);
});
