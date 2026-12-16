import assert from "node:assert/strict";
import { test } from "node:test";

import { MAX_VOICE_SECONDS, clock, mixToMono, voiceLengthProblem, wavName } from "./voice-audio.ts";

test("stereo is averaged into one channel", () => {
  const mono = mixToMono([Float32Array.from([1, 0.5]), Float32Array.from([0, 0.5])]);
  assert.deepEqual([...mono], [0.5, 0.5]);
  const single = Float32Array.from([0.2]);
  assert.equal(mixToMono([single]), single);
});

test("a voice must have sound and fit the server's limit", () => {
  assert.match(voiceLengthProblem(0.2) ?? "", /empty/u);
  assert.equal(voiceLengthProblem(45), null);
  assert.equal(voiceLengthProblem(MAX_VOICE_SECONDS), null);
  assert.match(voiceLengthProblem(MAX_VOICE_SECONDS + 1) ?? "", /4 minutes/u);
});

test("the timer and file name read plainly", () => {
  assert.equal(clock(65.9), "1:05");
  assert.equal(clock(0), "0:00");
  assert.equal(wavName("Ada intro.mov"), "Ada intro.wav");
  assert.equal(wavName(".webm"), "voice.wav");
});
