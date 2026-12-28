import assert from "node:assert/strict";
import { test } from "node:test";

import { MAX_WISH } from "../asset-library/group-video.ts";
import { BOX_LENGTHS } from "./start-video.ts";
import { isStarter, starters } from "./starters.ts";

test("a starter is a full brief about their own property, at a length the box offers", () => {
  for (const starter of starters("12 Palm Road")) {
    assert.match(starter.wish, /12 Palm Road/u, starter.label);
    assert.ok(starter.wish.length <= MAX_WISH, `${starter.label} is ${starter.wish.length} long`);
    assert.ok((BOX_LENGTHS as readonly number[]).includes(starter.seconds), starter.label);
    for (const part of [/^Opening: /u, /\n\nMiddle: /u, /\n\nEnding: /u, /\n\nHow I sound: /u, /only what is in my notes/u]) assert.match(starter.wish, part, starter.label);
    for (const part of ["Opening", "Middle", "Ending"]) {
      const words = new RegExp(`${part}: ([^\n]+)`, "u").exec(starter.wish)?.[1]?.split(" ").length ?? 0;
      assert.ok(words >= 20, `${starter.label}: the ${part.toLowerCase()} says too little (${words} words)`);
    }
  }
});

test("a starter leaves who is filming to the choice on the script page", () => {
  for (const { label, wish } of starters("my property")) assert.doesNotMatch(wish, /selfie|phone|friend films|close-up|camera/iu, label);
});

test("a starter leaves no blank to fill and states no fact nobody gave", () => {
  for (const { label, wish } of starters("my property")) assert.doesNotMatch(wish, /[[\]{}$_]|\d/u, label);
});

test("starters are offered over an empty box or another starter, never over typed words", () => {
  const [first] = starters("12 Palm Road");
  assert.equal(isStarter("", "12 Palm Road"), true);
  assert.equal(isStarter(first!.wish, "12 Palm Road"), true);
  assert.equal(isStarter(`${first!.wish} Make it funny.`, "12 Palm Road"), false);
});
