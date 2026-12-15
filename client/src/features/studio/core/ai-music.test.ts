import assert from "node:assert/strict";
import { test } from "node:test";

import { DEFAULT_MUSIC_SECONDS, MAX_MUSIC_SECONDS, MIN_MUSIC_SECONDS, MUSIC_MOODS, musicLabel, musicSeconds, musicStyle } from "./ai-music.ts";

test("music is as long as the video, within what kie.ai can make", () => {
  assert.equal(musicSeconds(41.2), 42);
  assert.equal(musicSeconds(3), MIN_MUSIC_SECONDS);
  assert.equal(musicSeconds(900), MAX_MUSIC_SECONDS);
  assert.equal(musicSeconds(0), DEFAULT_MUSIC_SECONDS);
  assert.equal(musicSeconds(Number.NaN), DEFAULT_MUSIC_SECONDS);
});

test("the person's own words win over the mood, and are trimmed to the limit", () => {
  assert.equal(musicStyle("calm", "  sad   violin  "), "sad violin");
  assert.equal(musicStyle("calm", ""), MUSIC_MOODS.find((m) => m.id === "calm")?.style);
  assert.equal(musicStyle("upbeat", "a".repeat(500)).length, 400);
});

test("each track gets its own name within the 60-character limit", () => {
  assert.equal(musicLabel("upbeat", "", 0), "AI music: Upbeat 1");
  assert.equal(musicLabel("upbeat", "", 1), "AI music: Upbeat 2");
  assert.ok(musicLabel("calm", "x".repeat(100), 1).length <= 60);
});
