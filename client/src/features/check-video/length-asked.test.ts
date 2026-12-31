import assert from "node:assert/strict";
import { test } from "node:test";

import { clipLengths } from "./cuts.ts";
import { lengthAsked, soundsLikeLength } from "./length-asked.ts";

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

test("every everyday way of asking for less makes the video shorter", () => {
  for (const asked of ["make it short", "make video short", "I want a short video", "make it more concise", "cut it down", "reduce the length", "reduce the time", "too lengthy", "trim it down", "make it quicker", "condense it", "shrink it"]) {
    const seconds = lengthAsked(asked, 30, 3);
    assert.ok(seconds !== null && seconds < 30, asked);
  }
  for (const asked of ["add a short pause", "make it not too short", "mention the short walk to the MRT", "make the title short", "a long sofa in view", "make it more fun"]) assert.equal(lengthAsked(asked, 30, 3), null, asked);
  for (const asked of ["make it long", "extend it", "increase the length"]) assert.ok((lengthAsked(asked, 30, 3) ?? 0) > 30, asked);
});

test("the wordings that once changed nothing now change the length", () => {
  const asked: readonly (readonly [string, number])[] = [
    ["make it 15", 15], ["its too long, make it 15", 15], ["make it a minute", 60], ["1.5 minutes", 90], ["half a minute", 30],
    ["reduce the video from 30 seconds to 15 seconds", 15], ["15秒", 15], ["改成十五秒", 15], ["15 detik", 15], ["make it 20 and funnier", 20], ["20", 20], ["mention the price and make it 20 seconds", 20], ["say hello first, then make it 15 seconds", 15], ["make it 1:30", 90], ["make it 2 mins 30", 150], ["2m30s", 150], ["I want it to be 20", 20], ["the video is 30 seconds but I want 15", 15], ["one and a half minutes", 90], ["remove the last 5 seconds", 35],
  ];
  for (const [change, seconds] of asked) assert.equal(lengthAsked(change, 40, 3), seconds, change);
  for (const change of ["trim it", "not so long", "trim the script", "keep it short", "keep it brief", "short", "short pls", "make it shorter but keep the opening", "make it shorter and say the price", "mention the price and make it shorter", "短一点", "太长了", "lebih pendek", "más corto"]) {
    assert.equal(lengthAsked(change, 40, 3), 30, change);
  }
});

test("one thing shown for longer leaves the whole video alone", () => {
  for (const change of ["show the kitchen longer", "hold on the view longer", "stay on the sofa longer", "make the kitchen longer", "开头短一点", "say it is a 3 bedroom, 15 seconds to the lift", "say the price and make it sound shorter"]) assert.equal(lengthAsked(change, 30, 3), null, change);
});

test("a wish about length that cannot be read is noticed", () => {
  assert.equal(soundsLikeLength("I need the duration different"), true);
  assert.equal(soundsLikeLength("make it funnier"), false);
  assert.equal(soundsLikeLength("show the kitchen longer"), false);
});
