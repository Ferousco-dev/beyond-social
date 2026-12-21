import assert from "node:assert/strict";
import { test } from "node:test";

import { projectDuration, timelineEnd } from "./find.ts";
import { contentLength, currentMusic, MUSIC_TRACK_ID, setBackgroundMusic } from "./music.ts";
import { addItem } from "./ops.ts";
import { type Item, type Project, type Result } from "./types.ts";
import { emptyProject, parseProject } from "./validate.ts";

function must(result: Result<Project>): Project {
  assert.ok(result.ok, result.ok ? "" : result.error);
  return result.value;
}

const clip: Item = { kind: "video", id: "a", start: 0, duration: 10, src: "media/a", trimIn: 0, sourceDuration: 10, volume: 1 };
let counter = 0;
const id = (): string => `m${(counter += 1)}`;
const music = (project: Project): Item[] => project.tracks.find((t) => t.id === MUSIC_TRACK_ID)?.items ?? [];

test("a song goes on whole, from the start, even when the video is shorter", () => {
  const project = must(setBackgroundMusic(must(addItem(emptyProject(), "video", clip)), { src: "lib:calm", seconds: 30, volume: 0.25 }, id));
  assert.deepEqual(music(project).map((p) => [p.start, p.duration, p.kind === "audio" ? p.trimIn : -1]), [[0, 30, 0]]);
  assert.ok(parseProject(project).ok, "the project stays valid");
  assert.equal(currentMusic(project)?.volume, 0.25);
});

test("music past the last clip never makes the video longer, but the timeline shows all of it", () => {
  const project = must(setBackgroundMusic(must(addItem(emptyProject(), "video", clip)), { src: "lib:a", seconds: 30, volume: 0.25 }, id));
  assert.equal(projectDuration(project), 10);
  assert.equal(contentLength(project), 10);
  assert.equal(timelineEnd(project), 30);
});

test("choosing another song replaces the music", () => {
  const first = must(setBackgroundMusic(must(addItem(emptyProject(), "video", clip)), { src: "lib:a", seconds: 30, volume: 0.25 }, id));
  const second = must(setBackgroundMusic(first, { src: "lib:b", seconds: 12, volume: 0.5 }, id));
  assert.equal(music(second).length, 1);
  assert.equal(currentMusic(second)?.src, "lib:b");
});

test("taking the music out, or adding it to an empty video, leaves no music track", () => {
  const withMusic = must(setBackgroundMusic(must(addItem(emptyProject(), "video", clip)), { src: "lib:a", seconds: 5, volume: 0.25 }, id));
  assert.equal(must(setBackgroundMusic(withMusic, null, id)).tracks.some((t) => t.id === MUSIC_TRACK_ID), false);
  assert.equal(currentMusic(must(setBackgroundMusic(emptyProject(), { src: "lib:a", seconds: 5, volume: 0.25 }, id))), null);
});

test("changing the volume keeps the same music pieces, so playing music is not restarted", () => {
  const first = must(setBackgroundMusic(must(addItem(emptyProject(), "video", clip)), { src: "lib:calm", seconds: 4, volume: 0.25 }, id));
  const louder = must(setBackgroundMusic(first, { src: "lib:calm", seconds: 4, volume: 0.6 }, id));
  assert.deepEqual(music(louder).map((p) => p.id), music(first).map((p) => p.id));
  assert.equal(currentMusic(louder)?.volume, 0.6);
  const other = must(setBackgroundMusic(louder, { src: "lib:other", seconds: 4, volume: 0.6 }, id));
  assert.notEqual(music(other)[0]?.id, music(louder)[0]?.id);
});
