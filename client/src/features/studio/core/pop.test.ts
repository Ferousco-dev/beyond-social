import assert from "node:assert/strict";
import { test } from "node:test";

import { popAt, popGroups } from "./pop.ts";

const say = (text: string) => text.split(" ").map((word, i) => ({ text: word, start: i * 0.3, end: i * 0.3 + 0.3 }));

test("pop captions show at most three words at a time and start a new group after a sentence or a comma", () => {
  assert.deepEqual(popGroups(say("this home might just have the best view, honestly")).map((g) => [g.from, g.to]), [[0, 3], [3, 6], [6, 8], [8, 9]]);
});

test("the words being said are the ones shown, popping in when they start", () => {
  const words = say("you guys know I love the East side");
  const midway = popAt(words, 1.0);
  assert.equal(midway?.from, 3);
  assert.equal(midway?.to, 6);
  assert.ok(Math.abs((midway?.grow ?? 0) - 0.1 / 0.12) < 1e-9);
  assert.equal(popAt(words, 2.0)?.grow, 1);
  assert.equal(popAt(words, 0)?.from, 0);
  assert.equal(popAt([], 1), null);
});
