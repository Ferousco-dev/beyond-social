import assert from "node:assert/strict";
import { test } from "node:test";

import { piecesOfPrompt } from "./sent-text.ts";

const PROMPT = 'Image 1 is real.\nShe walks in.\nPhone footage.\nWord for word: "It\'s \'home\' to me."\nReal footage only.';

test("marking the person's words never changes the prompt shown", () => {
  for (const own of [["She walks in.", 'It\'s  "home" to me.'], ["Not in it"], ["", "  "], ["Image"]]) {
    assert.equal(piecesOfPrompt(PROMPT, own).map((piece) => piece.text).join(""), PROMPT);
  }
});

test("the shot and the words are marked as the person's own", () => {
  const own = piecesOfPrompt(PROMPT, ["She walks in.", 'It\'s  "home" to me.']).filter((piece) => piece.own);
  assert.deepEqual(own.map((piece) => piece.text), ["She walks in.", "It's 'home' to me."]);
});
