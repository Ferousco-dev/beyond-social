import assert from "node:assert/strict";
import { test } from "node:test";

import { posterSource } from "./poster.ts";
import { type Project } from "./types.ts";

const video = (id: string, start: number, trimIn = 0, duration = 4) => ({
  id, kind: "video" as const, start, duration, src: `media:${id}`, trimIn, sourceDuration: 20, volume: 1, x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1,
});

const project = (items: ReturnType<typeof video>[]): Project =>
  ({ tracks: [{ id: "t", kind: "video", items }] }) as unknown as Project;

test("the picture comes from the clip the video opens with", () => {
  const got = posterSource(project([video("late", 8), video("first", 0, 3)]));
  assert.deepEqual(got, { src: "media:first", at: 3.5 });
});

test("a very short clip is photographed in its middle, not past its end", () => {
  assert.deepEqual(posterSource(project([video("blink", 0, 0, 0.4)])), { src: "media:blink", at: 0.2 });
});

test("a project with no video has no picture", () => {
  assert.equal(posterSource(project([])), null);
});
