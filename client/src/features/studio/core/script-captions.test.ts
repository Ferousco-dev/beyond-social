import assert from "node:assert/strict";
import { test } from "node:test";

import { scriptCaptions, spokenWords } from "./script-captions.ts";

test("every word of the script gets its moment, in order, inside the clip", () => {
  const words = spokenWords("Welcome to this bright three bedroom home.", 6);
  assert.equal(words.length, 7);
  assert.ok(words[0]!.start > 0);
  assert.ok(words.at(-1)!.end < 6);
  words.forEach((word, index) => assert.ok(index === 0 || word.start >= words[index - 1]!.end - 1e-9));
  assert.ok(words[5]!.end - words[5]!.start > words[1]!.end - words[1]!.start, "a longer word takes longer to say");
});

test("captions sit where the agent's clip sits on the timeline, with nothing listened to", () => {
  let n = 0;
  const captions = scriptCaptions("Here is the kitchen. It was redone last year, with stone worktops.", { start: 15, duration: 8 }, () => `c${++n}`);
  assert.ok(captions.length >= 2);
  assert.ok(captions[0]!.start >= 15);
  assert.ok(captions.at(-1)!.start + captions.at(-1)!.duration <= 23 + 1e-9);
  assert.equal(captions.map((caption) => caption.text).join(" "), "Here is the kitchen. It was redone last year, with stone worktops.");
});

test("no words, no captions", () => {
  assert.deepEqual(scriptCaptions("  ", { start: 0, duration: 5 }, () => "x"), []);
});
