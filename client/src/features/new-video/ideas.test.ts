import assert from "node:assert/strict";
import { test } from "node:test";

import { MAX_WISH } from "../asset-library/group-video.ts";
import { boxIdea, nearestLength } from "./ideas.ts";
import { BOX_LENGTHS } from "./start-video.ts";

test("an idea asks for a length the box offers", () => {
  assert.equal(nearestLength(20), 15);
  assert.equal(nearestLength(45), 30);
  assert.equal(nearestLength(600), 180);
  assert.ok((BOX_LENGTHS as readonly number[]).includes(boxIdea({ idea: "Show the balcony." }).seconds));
});

test("an idea is a whole brief that fits the box: an opening, an ending and only true facts", () => {
  const { wish } = boxIdea({ idea: "x".repeat(300) });
  assert.ok(wish.length <= MAX_WISH - 80);
  for (const part of [/Opening/u, /Ending/u, /only what is in my notes/u]) assert.match(wish, part);
});
