import assert from "node:assert/strict";
import { test } from "node:test";

import { captionsFromWords } from "./captions.ts";
import { MUSIC_TRACK_ID, setBackgroundMusic } from "./music.ts";
import { addItem } from "./ops.ts";
import { encodeWav, hasSound, MAX_SPEECH_SECONDS, SPEECH_RATE, wholeTimeline, withoutMusic } from "./speech.ts";
import { type Item, type Project, type Result } from "./types.ts";
import { emptyProject } from "./validate.ts";

function must(result: Result<Project>): Project {
  assert.ok(result.ok, result.ok ? "" : result.error);
  return result.value;
}

const clip = (volume: number): Item => ({ kind: "video", id: "a", start: 0, duration: 10, src: "media/a", trimIn: 0, sourceDuration: 10, volume });
let counter = 0;
const id = (): string => `m${(counter += 1)}`;

test("captions listen to the clips and voices, never the background music", () => {
  const project = must(setBackgroundMusic(must(addItem(emptyProject(), "video", clip(1))), { src: "lib:calm", seconds: 4, volume: 0.25 }, id));
  const heard = withoutMusic(project);
  assert.equal(heard.tracks.some((track) => track.id === MUSIC_TRACK_ID), false);
  assert.equal(heard.tracks.some((track) => track.items.length > 0), true);
});

test("a video with only music, or only muted clips, has nothing to caption", () => {
  const musicOnly = must(setBackgroundMusic(must(addItem(emptyProject(), "video", clip(0))), { src: "lib:calm", seconds: 4, volume: 0.25 }, id));
  assert.equal(hasSound(musicOnly), false);
  assert.equal(hasSound(must(addItem(emptyProject(), "video", clip(1)))), true);
});

test("the sound file is a valid mono 16 kHz WAV of the right size", () => {
  const wav = encodeWav(new Float32Array([0, 1, -1, 2]));
  const view = new DataView(wav.buffer);
  assert.equal(String.fromCharCode(...wav.slice(0, 4)), "RIFF");
  assert.equal(String.fromCharCode(...wav.slice(8, 12)), "WAVE");
  assert.equal(view.getUint16(22, true), 1);
  assert.equal(view.getUint32(24, true), SPEECH_RATE);
  assert.equal(wav.length, 44 + 8);
  assert.equal(view.getInt16(46, true), 32767);
  assert.equal(view.getInt16(48, true), -32768);
  assert.equal(view.getInt16(50, true), 32767, "loud samples are clamped, not wrapped");
});

test("a whole video up to the listening limit fits in one file", () => {
  assert.ok(MAX_SPEECH_SECONDS >= 180, "a 3-minute video must fit");
  assert.ok(44 + MAX_SPEECH_SECONDS * SPEECH_RATE * 2 <= 18 * 1024 * 1024);
});

test("words heard in the mix land at the same time on the timeline", () => {
  const captions = captionsFromWords(
    [
      { text: "Welcome", start: 12.0, end: 12.5 },
      { text: "home.", start: 12.5, end: 13.0 },
    ],
    wholeTimeline(30),
    id,
  );
  assert.equal(captions.length, 1);
  assert.equal(captions[0]?.start, 12);
});
