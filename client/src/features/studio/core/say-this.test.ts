import assert from "node:assert/strict";
import { test } from "node:test";

import { DEFAULT_BUBBLE } from "./bubble.ts";
import { DEFAULT_CAPTION_STYLE } from "./captions.ts";
import { addItem } from "./ops.ts";
import { sayRequest } from "./say-this.ts";
import { type Item, type Project } from "./types.ts";
import { emptyProject } from "./validate.ts";

const clip = (id: string, start: number, duration: number): Item => ({ kind: "video", id, start, duration, src: `media:${id}`, trimIn: 0, sourceDuration: duration, volume: 1 });
const said = (id: string, start: number, text: string): Item => ({ kind: "caption", id, start, duration: 2, text, style: DEFAULT_CAPTION_STYLE });

function build(...placed: readonly (readonly [string, Item])[]): Project {
  return placed.reduce((project, [track, item]) => {
    const next = addItem(project, track, item);
    assert.ok(next.ok, next.ok ? "" : next.error);
    return next.value;
  }, emptyProject());
}

const tour = build(
  ["video", clip("living", 0, 8)],
  ["video", clip("kitchen", 8, 20)],
  ["captions", said("c1", 0.5, "Welcome to this home")],
  ["captions", said("c2", 3, "It has three bedrooms")],
  ["captions", said("c3", 9, "And here is the kitchen")],
);

test("changing one caption remakes the clip under it, saying every caption over that clip in order", () => {
  const request = sayRequest(tour, "c2");
  assert.ok(request.ok);
  assert.equal(request.value.replaces, "living");
  assert.equal(request.value.seconds, 8);
  assert.match(request.value.prompt, /Says: Welcome to this home It has three bedrooms$/u);
  assert.doesNotMatch(request.value.prompt, /kitchen/u, "the next clip's words are not said in this one");
});

test("a clip longer than one generation is made as the longest one allowed", () => {
  const request = sayRequest(tour, "c3");
  assert.ok(request.ok);
  assert.equal(request.value.replaces, "kitchen");
  assert.equal(request.value.seconds, 15);
});

test("the person in a bubble is never the clip that gets made again", () => {
  const withAgent = build(["video", clip("tour", 0, 8)], ["overlay", { ...clip("agent", 0, 8), bubble: DEFAULT_BUBBLE } as Item], ["captions", said("c1", 1, "Hello")]);
  const request = sayRequest(withAgent, "c1");
  assert.ok(request.ok);
  assert.equal(request.value.replaces, "tour");
});

test("nothing is asked for when there is no clip, the clip is too short, or there are no words", () => {
  assert.equal(sayRequest(build(["captions", said("c1", 1, "Hello")]), "c1").ok, false);
  assert.equal(sayRequest(build(["video", clip("short", 0, 2)], ["captions", said("c1", 0, "Hello")]), "c1").ok, false);
  assert.equal(sayRequest(build(["video", clip("a", 0, 8)], ["captions", said("c1", 1, "   ")]), "c1").ok, false);
  assert.equal(sayRequest(tour, "living").ok, false, "only a caption can be said");
});
