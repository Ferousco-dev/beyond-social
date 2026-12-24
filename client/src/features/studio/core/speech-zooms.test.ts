import assert from "node:assert/strict";
import { test } from "node:test";

import { animatedAt } from "./animate.ts";
import { DEFAULT_BUBBLE } from "./bubble.ts";
import { DEFAULT_CAPTION_STYLE } from "./captions.ts";
import { addItem } from "./ops.ts";
import { hasZooms, removeZooms, ZOOM, zoomOnSpeech } from "./speech-zooms.ts";
import { type Item, type Project, projectSchema } from "./types.ts";
import { emptyProject } from "./validate.ts";

const clip = (id: string, start: number, duration: number): Item => ({ kind: "video", id, start, duration, src: `media:${id}`, trimIn: 0, sourceDuration: duration, volume: 1 });
const said = (id: string, start: number, duration: number): Item => ({ kind: "caption", id, start, duration, text: "words", style: DEFAULT_CAPTION_STYLE });

function build(...placed: readonly (readonly [string, Item])[]): Project {
  return placed.reduce((project, [track, item]) => {
    const next = addItem(project, track, item);
    assert.ok(next.ok, next.ok ? "" : next.error);
    return next.value;
  }, emptyProject());
}

const videoOf = (project: Project, id: string): Item => {
  const found = project.tracks.flatMap((t) => t.items).find((i) => i.id === id);
  assert.ok(found);
  return found;
};

const tour = build(["video", clip("a", 0, 8)], ["video", clip("b", 8, 8)], ["captions", said("p1", 0.5, 2)], ["captions", said("p2", 3, 2)], ["captions", said("p3", 9, 3)]);

test("the picture comes in while the first phrase is said, and is back out for the phrase after", () => {
  const zoomed = zoomOnSpeech(tour);
  assert.ok(zoomed.ok);
  assert.ok(projectSchema.safeParse(zoomed.value).success);
  const a = videoOf(zoomed.value, "a");
  assert.equal(animatedAt(a, 0.2).scale, 1, "full size before the words start");
  assert.equal(animatedAt(a, 1.5).scale, ZOOM, "in close while the first phrase is said");
  assert.equal(animatedAt(a, 2.6).scale, 1, "back out when it ends");
  assert.equal(animatedAt(a, 4).scale, 1, "the second phrase is left at full size");
  assert.equal(animatedAt(videoOf(zoomed.value, "b"), 2.5).scale, ZOOM, "the third phrase zooms the clip it is said over, in that clip's own time");
});

test("a zoomed picture never shows past its own edge, and keeps the top where the face is", () => {
  const zoomed = zoomOnSpeech(tour);
  assert.ok(zoomed.ok);
  const at = animatedAt(videoOf(zoomed.value, "a"), 1.5);
  const y = at.y ?? 0.5;
  assert.ok(y > 0.5, "the frame slides down so more of the top stays in");
  assert.ok(y - 0.5 <= (at.scale - 1) / 2 + 1e-9, "no black bar opens at the top");
});

test("zooms follow words, so a video with no captions is refused in plain words", () => {
  const silent = zoomOnSpeech(build(["video", clip("a", 0, 8)]));
  assert.equal(silent.ok, false);
  assert.match(silent.ok ? "" : silent.error, /captions first/u);
});

test("a person in a bubble is never zoomed, only the clip that fills the frame", () => {
  const withAgent = build(["video", clip("a", 0, 8)], ["overlay", { ...clip("agent", 0, 8), bubble: DEFAULT_BUBBLE } as Item], ["captions", said("p1", 1, 2)]);
  const zoomed = zoomOnSpeech(withAgent);
  assert.ok(zoomed.ok);
  assert.equal(animatedAt(videoOf(zoomed.value, "agent"), 2).scale, 1);
  assert.equal(animatedAt(videoOf(zoomed.value, "a"), 2).scale, ZOOM);
});

test("pressing it twice gives the same zooms, and removing them puts every clip back at full size", () => {
  const once = zoomOnSpeech(tour);
  assert.ok(once.ok);
  const twice = zoomOnSpeech(once.value);
  assert.ok(twice.ok);
  assert.deepEqual(twice.value, once.value);
  assert.equal(hasZooms(once.value), true);
  const cleared = removeZooms(once.value);
  assert.ok(cleared.ok);
  assert.equal(hasZooms(cleared.value), false);
  assert.deepEqual(cleared.value, tour);
});

test("a fade set by hand is kept when zooms are added and when they are removed", () => {
  const faded = build(["video", { ...clip("a", 0, 8), keyframes: [{ t: 7, opacity: 1 }, { t: 8, opacity: 0 }] } as Item], ["captions", said("p1", 1, 2)]);
  const zoomed = zoomOnSpeech(faded);
  assert.ok(zoomed.ok);
  assert.equal(animatedAt(videoOf(zoomed.value, "a"), 7.5).opacity, 0.5);
  const cleared = removeZooms(zoomed.value);
  assert.ok(cleared.ok);
  assert.deepEqual(cleared.value, faded);
});

test("a long clip of many phrases never holds more keyframes than a clip may", () => {
  const many = Array.from({ length: 30 }, (_, i): readonly [string, Item] => ["captions", said(`p${i}`, i * 2, 1.5)]);
  const zoomed = zoomOnSpeech(build(["video", clip("a", 0, 60)], ...many));
  assert.ok(zoomed.ok);
  assert.ok(projectSchema.safeParse(zoomed.value).success);
});
