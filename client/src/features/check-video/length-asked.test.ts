import assert from "node:assert/strict";
import { test } from "node:test";

import { clipLengths } from "./cuts.ts";
import { lengthAsked } from "./length-asked.ts";

test("make it shorter makes the video shorter, not only its words", () => {
  for (const change of ["Make it shorter", "shorten the video", "it's too long", "pls shorten it"]) {
    const next = lengthAsked(change, 25, 3);
    assert.equal(next, 18, change);
    assert.equal(clipLengths(next ?? 0, 3, null).reduce((sum, length) => sum + length, 0), 18);
  }
});

test("shorter keeps every picture when there is time for them", () => {
  assert.equal(lengthAsked("make it shorter", 25, 5), 20);
  assert.equal(lengthAsked("make it shorter", 20, 5), 15);
  assert.equal(lengthAsked("make it shorter", 5, 1), 5);
});

test("a length someone names is the length they get", () => {
  const asked: readonly (readonly [string, number])[] = [
    ["make it 15 seconds", 15], ["15s", 15], ["shorten to 15 sec", 15], ["Cut it down to 20 seconds", 20], ["a 10-second video", 10],
    ["make it fifteen seconds", 15], ["make the video 1 minute", 60], ["1 min 30 sec", 90], ["make it last for 20 seconds", 20],
    ["make the video 15 seconds with a stronger hook", 15], ["cut 5 seconds", 20], ["make it shorter by 5 seconds", 20], ["5 seconds shorter", 20],
    ["add 5 seconds", 30], ["cut it in half", 13], ["make it longer", 33], ["make it 2 seconds", 5], ["make it 10 minutes", 180],
  ];
  for (const [change, seconds] of asked) assert.equal(lengthAsked(change, 25, 3), seconds, change);
});

test("a change to one piece or to the words leaves the length alone", () => {
  for (const change of ["", "make it funnier", "make the hook shorter", "use shorter sentences", "the first 3 seconds should be exciting", "hold on the sofa for 3 seconds", "say it has 3 bedrooms", "mention it is 5 minutes from the MRT", "it is 5 min walk to the station", "add that it is 10 minutes away", "don't make it shorter"]) {
    assert.equal(lengthAsked(change, 25, 3), null, change);
  }
});
