import assert from "node:assert/strict";
import { test } from "node:test";

import { arrangeParts } from "./long-layout.ts";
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
