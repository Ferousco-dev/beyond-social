import assert from "node:assert/strict";
import { test } from "node:test";

import { MAX_WISH } from "../asset-library/group-video.ts";
import { boxIdea, nearestLength, referenceFor } from "./ideas.ts";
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

test("Make this brings the card's own video as the reference", () => {
  assert.equal(boxIdea({ idea: "Show the balcony.", example: { url: "https://www.tiktok.com/@a/video/1" } }).link, "https://www.tiktok.com/@a/video/1");
  assert.equal("link" in boxIdea({ idea: "Show the balcony." }), false);
});

test("one idea's video never stays for the next idea, and one the person added does", () => {
  assert.equal(referenceFor("b", "a", "a"), "add");
  assert.equal(referenceFor("a", "a", "a"), "keep");
  assert.equal(referenceFor("a", null, "a"), "add");
  assert.equal(referenceFor(undefined, "a", "a"), "remove");
  assert.equal(referenceFor(undefined, "mine", "a"), "keep");
  assert.equal(referenceFor(undefined, null, "a"), "remove", "an old card's error goes too");
});
