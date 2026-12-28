import assert from "node:assert/strict";
import { test } from "node:test";

import { MAX_WISH } from "../asset-library/group-video.ts";
import { INDUSTRIES } from "../auth/schemas.ts";
import { REAL_ESTATE, wordsFor } from "../industry/words.ts";
import { BOX_LENGTHS } from "./start-video.ts";
import { isStarter, starters } from "./starters.ts";

const everyone = ["", ...INDUSTRIES, "Car dealer"];
const LONG_NAME = "A place whose name is forty letters long";

test("every industry gets at least four ideas, each a full brief about their own place, at a length the box offers", () => {
  for (const industry of everyone) {
    const offered = starters(industry, "Palm Road");
    assert.ok(offered.length >= 4, industry);
    assert.equal(new Set(offered.map((starter) => starter.label)).size, offered.length, industry);
    for (const starter of offered) {
      const at = `${industry}: ${starter.label}`;
      assert.match(starter.wish, /Palm Road/u, at);
      assert.ok((BOX_LENGTHS as readonly number[]).includes(starter.seconds), at);
      for (const part of [/^Opening: /u, /\n\nMiddle: /u, /\n\nEnding: /u, /\n\nHow I sound: /u, /only what is in my notes/u]) assert.match(starter.wish, part, at);
      for (const part of ["Opening", "Middle", "Ending"]) {
        const words = new RegExp(`${part}: ([^\n]+)`, "u").exec(starter.wish)?.[1]?.split(" ").length ?? 0;
        assert.ok(words >= 20, `${at}: the ${part.toLowerCase()} says too little (${words} words)`);
      }
    }
    for (const starter of starters(industry, LONG_NAME)) assert.ok(starter.wish.length <= MAX_WISH, `${industry}: ${starter.label} is ${starter.wish.length} long`);
  }
});

test("only a property agent is offered ideas about a home", () => {
  for (const industry of everyone.filter((name) => name !== "" && name !== REAL_ESTATE)) {
    for (const { label, wish } of starters(industry, wordsFor(industry).mine)) assert.doesNotMatch(`${label} ${wish}`, /propert|\bhomes?\b|\bbuyers?\b|viewing|listing|bedroom|living room/iu, `${industry}: ${label}`);
  }
});

test("health and money ideas promise no result", () => {
  for (const { label, wish } of starters("Health & fitness", "my studio")) assert.match(wish, /Never promise results/u, label);
  for (const { label, wish } of starters("Finance & insurance", "my office")) assert.match(wish, /Never promise returns/u, label);
});

test("a starter leaves who is filming to the choice on the script page", () => {
  for (const industry of everyone) for (const { label, wish } of starters(industry, "it")) assert.doesNotMatch(wish, /selfie|phone|friend films|close-up|camera/iu, `${industry}: ${label}`);
});

test("a starter leaves no blank to fill and states no fact nobody gave", () => {
  for (const industry of everyone) for (const { label, wish } of starters(industry, "it")) assert.doesNotMatch(wish, /[[\]{}$_]|\d/u, `${industry}: ${label}`);
});

test("starters are offered over an empty box or another starter, never over typed words", () => {
  const [first] = starters(REAL_ESTATE, "Palm Road");
  assert.equal(isStarter("", REAL_ESTATE, "Palm Road"), true);
  assert.equal(isStarter(first!.wish, REAL_ESTATE, "Palm Road"), true);
  assert.equal(isStarter(`${first!.wish} Make it funny.`, REAL_ESTATE, "Palm Road"), false);
});
