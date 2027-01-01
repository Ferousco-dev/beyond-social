import assert from "node:assert/strict";
import { test } from "node:test";

import { arrangeParts, captionArrivals } from "./long-layout.ts";
import { type Item, type Project } from "./types.ts";
import { emptyProject } from "./validate.ts";

const ids = (): (() => string) => {
  let n = 0;
  return () => `id${++n}`;
};

const videoAt = (project: Project, src: string): Item | undefined => project.tracks.find((t) => t.kind === "video")?.items.find((i) => "src" in i && i.src === src);
const audioAt = (project: Project, src: string): Item | undefined => project.tracks.find((t) => t.kind === "audio")?.items.find((i) => "src" in i && i.src === src);

test("a part that arrives first is placed in its own slot, and moves up when an earlier part turns out shorter", () => {
  const newId = ids();
  const third = arrangeParts(emptyProject(), [{ src: "media:c", name: "Part 3", kind: "video", start: 25, duration: 15, volume: 1 }], newId);
  assert.ok(third.ok);
  assert.equal(videoAt(third.value, "media:c")?.start, 25);
  const all = arrangeParts(third.value, [
    { src: "media:a", name: "Part 1", kind: "video", start: 0, duration: 8, volume: 1 },
    { src: "media:c", name: "Part 3", kind: "video", start: 18, duration: 15, volume: 1 },
  ], newId);
  assert.ok(all.ok);
  assert.equal(videoAt(all.value, "media:a")?.start, 0);
  assert.equal(videoAt(all.value, "media:c")?.start, 18);
  assert.equal(all.value.tracks.find((t) => t.kind === "video")?.items.length, 2);
});

test("a voice heard over a part moves with its clip", () => {
  const newId = ids();
  const first = arrangeParts(emptyProject(), [
    { src: "media:b", name: "Part 2", kind: "video", start: 10, duration: 10, volume: 1 },
    { src: "media:bv", name: "Part 2 voice", kind: "audio", start: 10, duration: 10, volume: 1 },
  ], newId);
  assert.ok(first.ok);
  const moved = arrangeParts(first.value, [
    { src: "media:b", name: "Part 2", kind: "video", start: 7, duration: 10, volume: 1 },
    { src: "media:bv", name: "Part 2 voice", kind: "audio", start: 7, duration: 10, volume: 1 },
  ], newId);
  assert.ok(moved.ok);
  assert.equal(audioAt(moved.value, "media:bv")?.start, 7);
});

test("the person's own footage plays its slot but keeps its whole length to stretch", () => {
  const placed = arrangeParts(emptyProject(), [{ src: "media:tour", name: "Part 2", kind: "video", start: 8, duration: 15, volume: 1, sourceSeconds: 92.5 }], ids());
  assert.ok(placed.ok);
  const item = videoAt(placed.value, "media:tour");
  assert.ok(item && "sourceDuration" in item);
  assert.equal(item.duration, 15);
  assert.equal(item.sourceDuration, 92.5);
});

test("pieces of one long video each play their own stretch, and stay apart when the parts are placed again", () => {
  const newId = ids();
  const pieces = [
    { src: "media:tour", name: "Part 1", kind: "video" as const, start: 0, duration: 14, volume: 1, sourceSeconds: 40, trimIn: 0 },
    { src: "media:tour", name: "Part 2", kind: "video" as const, start: 14, duration: 13, volume: 1, sourceSeconds: 40, trimIn: 14 },
  ];
  const first = arrangeParts(emptyProject(), pieces, newId);
  assert.ok(first.ok);
  const again = arrangeParts(first.value, [...pieces, { src: "media:c", name: "Part 3", kind: "video", start: 27, duration: 5, volume: 1 }], newId);
  assert.ok(again.ok);
  const tour = again.value.tracks.find((t) => t.kind === "video")?.items.filter((i) => "src" in i && i.src === "media:tour") ?? [];
  assert.deepEqual(
    tour.map((item) => ("trimIn" in item ? [item.start, item.trimIn, item.duration] : [])),
    [
      [0, 0, 14],
      [14, 14, 13],
    ],
  );
});

test("the agent's clip lands on the overlay track as a bubble, over the tour and not after it", () => {
  const bubble = { x: 0.76, y: 0.17, size: 0.36 };
  const placed = arrangeParts(emptyProject(), [
    { src: "media:tour", name: "Your video", kind: "video", start: 0, duration: 15, volume: 0, sourceSeconds: 30 },
    { src: "media:agent", name: "Agent 1", kind: "video", start: 0, duration: 12, volume: 1, speech: true, track: "overlay", bubble },
  ], ids());
  assert.ok(placed.ok);
  assert.equal(videoAt(placed.value, "media:agent"), undefined, "never on the main video track");
  const over = placed.value.tracks.find((t) => t.kind === "overlay")?.items[0];
  assert.ok(over?.kind === "video");
  assert.deepEqual(over.bubble, bubble);
  assert.equal(over.start, 0);
  assert.equal(videoAt(placed.value, "media:tour")?.start, 0);
});

test("a bubble the person moved or hid stays that way when the parts are arranged again", () => {
  const first = arrangeParts(emptyProject(), [{ src: "media:agent", name: "Agent 1", kind: "video", start: 0, duration: 12, volume: 1, track: "overlay", bubble: { x: 0.76, y: 0.17, size: 0.36 } }], ids());
  assert.ok(first.ok);
  const moved: Project = {
    ...first.value,
    tracks: first.value.tracks.map((t) => ({ ...t, items: t.items.map((i) => (i.kind === "video" ? { ...i, bubble: { x: 0.2, y: 0.8, size: 0.5, hidden: true } } : i)) })),
  };
  const again = arrangeParts(moved, [{ src: "media:agent", name: "Agent 1", kind: "video", start: 3, duration: 12, volume: 1, track: "overlay", bubble: { x: 0.76, y: 0.17, size: 0.36 } }], ids());
  assert.ok(again.ok);
  const over = again.value.tracks.find((t) => t.kind === "overlay")?.items[0];
  assert.ok(over?.kind === "video");
  assert.deepEqual(over.bubble, { x: 0.2, y: 0.8, size: 0.5, hidden: true });
  assert.equal(over.start, 3);
});

test("a spoken clip gets captions from the script once, when it lands, and never again", () => {
  const empty = emptyProject();
  const newId = ids();
  const agent = { src: "media:agent", name: "Presenter 1", kind: "video" as const, start: 0, duration: 8, volume: 1, track: "overlay" as const, bubble: { x: 0.76, y: 0.17, size: 0.36 } };
  const landed = arrangeParts(empty, [agent], newId);
  assert.ok(landed.ok);
  const spoken = [{ src: "media:agent", says: "Welcome in. This is the living room.", start: 0, duration: 8 }];
  const captioned = captionArrivals(empty, landed.value, spoken, newId);
  assert.ok(captioned.ok);
  const captions = (project: Project): Item[] => project.tracks.find((t) => t.kind === "caption")?.items ?? [];
  assert.ok(captions(captioned.value).length > 0);
  const cleared: Project = { ...captioned.value, tracks: captioned.value.tracks.map((t) => (t.kind === "caption" ? { ...t, items: [] } : t)) };
  const again = captionArrivals(cleared, cleared, spoken, newId);
  assert.ok(again.ok);
  assert.equal(captions(again.value).length, 0, "captions the person removed stay removed");
});

test("a part set back in its slot takes its captions with it", () => {
  const newId = ids();
  const slot = (src: string, start: number) => ({ src, name: src, kind: "video" as const, start, duration: 4, volume: 1 });
  const placed = arrangeParts(emptyProject(), [slot("media:a", 4), slot("media:b", 0)], newId);
  assert.ok(placed.ok);
  const captioned = captionArrivals(emptyProject(), placed.value, [{ src: "media:a", says: "Kitchen", start: 4, duration: 4 }, { src: "media:b", says: "Garden", start: 0, duration: 4 }], newId);
  assert.ok(captioned.ok);
  const back = arrangeParts(captioned.value, [slot("media:a", 0), slot("media:b", 4)], newId);
  assert.ok(back.ok);
  const said = back.value.tracks.flatMap((t) => t.items).flatMap((i) => (i.kind === "caption" ? [[i.text, Math.floor(i.start / 4)]] : []));
  assert.deepEqual(said, [["Kitchen", 0], ["Garden", 1]]);
});
