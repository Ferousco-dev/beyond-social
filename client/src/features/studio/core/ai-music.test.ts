import assert from "node:assert/strict";
import { test } from "node:test";

import { DEFAULT_MUSIC_SECONDS, MAX_MUSIC_SECONDS, MIN_MUSIC_SECONDS, musicLabel, musicSeconds, musicStyle } from "./ai-music.ts";

test("music is as long as the video, within what kie.ai can make", () => {
  assert.equal(musicSeconds(41.2), 42);
  assert.equal(musicSeconds(3), MIN_MUSIC_SECONDS);
  assert.equal(musicSeconds(900), MAX_MUSIC_SECONDS);
  assert.equal(musicSeconds(0), DEFAULT_MUSIC_SECONDS);
  assert.equal(musicSeconds(Number.NaN), DEFAULT_MUSIC_SECONDS);
});

test("the description is one line within the limit, and blank means nothing to make", () => {
  assert.equal(musicStyle("  sad \n  violin  "), "sad violin");
  assert.equal(musicStyle("   "), "");
  assert.equal(musicStyle("a".repeat(500)).length, 400);
});

test("each track gets its own name, and the number is never cut off", () => {
  assert.equal(musicLabel("soft guitar", 0), "AI music: soft guitar 1");
  assert.equal(musicLabel("soft guitar", 1), "AI music: soft guitar 2");
  const long = musicLabel("x".repeat(100), 1);
  assert.ok(long.length <= 60 && long.endsWith(" 2"), long);
});
