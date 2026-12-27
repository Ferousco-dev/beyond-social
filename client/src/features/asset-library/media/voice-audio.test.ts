import assert from "node:assert/strict";
import { test } from "node:test";

import { MAX_VOICE_SECONDS, clock, mixToMono, voiceLengthProblem, voiceNote, wavName } from "./voice-audio.ts";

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

test("a voice that will be cloned is asked for as the whole passage, in a quiet closed room", () => {
  assert.match(voiceNote(null, true) ?? "", /quiet, closed room/u);
  assert.match(voiceNote(45, true) ?? "", /whole passage/u);
  assert.equal(voiceNote(60, true), null);
});

test("with cloning off the recorder says nothing new", () => {
  assert.equal(voiceNote(null, false), null);
  assert.equal(voiceNote(12, false), "30 seconds or more sounds more like you.");
  assert.equal(voiceNote(31, false), null);
});

test("the recorder never names who makes the voice", () => {
  for (const note of [voiceNote(null, true), voiceNote(5, true), voiceNote(5, false)]) assert.doesNotMatch(note ?? "", /eleven|clone|seedance|kie/iu);
});
