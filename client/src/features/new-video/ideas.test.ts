import assert from "node:assert/strict";
import { test } from "node:test";

import { MAX_WISH } from "../asset-library/group-video.ts";
import { nearestLength, starterIdeas, weekIdeas } from "./ideas.ts";
import { BOX_LENGTHS } from "./start-video.ts";

test("an idea asks for a length the box offers", () => {
  assert.equal(nearestLength(20), 15);
  assert.equal(nearestLength(45), 30);
  assert.equal(nearestLength(600), 180);
  for (const idea of starterIdeas("YT Home")) assert.ok((BOX_LENGTHS as readonly number[]).includes(idea.seconds));
});

test("today's idea leads and no more than three show", () => {
  const idea = (day: string) => ({ title: day, idea: `Do ${day}`, day, seconds: 30 });
  const shown = weekIdeas({ week: "2026-W52", ideas: ["Monday", "Tuesday", "Friday", "Saturday", "Sunday"].map(idea) }, new Date("2026-12-25T09:00:00Z"));
  assert.deepEqual(shown.map((item) => [item.title, item.today]), [["Friday", true], ["Saturday", false], ["Sunday", false]]);
});

test("every idea is a whole brief that fits the box: an opening, an ending and only true facts", () => {
  const long = "A very long property name of forty letters";
  const week = weekIdeas({ week: "2026-W52", ideas: [{ title: "a", idea: "x".repeat(300), day: "Friday" }] }, new Date("2026-12-25T09:00:00Z"));
  for (const idea of [...starterIdeas(long, ["Living room", "Living room 2", "Kitchen", "Balcony"]), ...week]) {
    assert.ok(idea.wish.length <= MAX_WISH - 80, `${idea.title} is ${idea.wish.length}`);
    for (const part of [/Opening/u, /Ending/u, /only what is in my notes/u]) assert.match(idea.wish, part);
  }
});

test("the tour names each room once, in order", () => {
  assert.match(starterIdeas("YT Home", ["Living room", "Living room 2", "Kitchen"])[0]!.wish, /The walk: living room, then kitchen\./u);
});
