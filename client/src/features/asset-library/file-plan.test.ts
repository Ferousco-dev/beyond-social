import assert from "node:assert/strict";
import { test } from "node:test";

import { planFile } from "./types.ts";

const file = (name: string, type: string): File => new File([new Uint8Array(4)], name, { type });

test("a face video goes to the frame picker; a face photo is kept", () => {
  assert.equal(planFile("face", file("me.mp4", "video/mp4")).use, "frame");
  assert.equal(planFile("face", file("me.mov", "video/quicktime")).use, "frame");
  assert.equal(planFile("face", file("me.jpg", "image/jpeg")).use, "as-is");
  assert.equal(planFile("face", file("me.gif", "image/gif")).use, "refused");
});

test("a voice video or a browser recording has its sound taken out", () => {
  assert.equal(planFile("voice", file("talk.mp4", "video/mp4")).use, "sound");
  assert.equal(planFile("voice", file("rec.webm", "audio/webm")).use, "sound");
  assert.equal(planFile("voice", file("take.mp3", "audio/mpeg")).use, "as-is");
  assert.equal(planFile("voice", file("notes.pdf", "application/pdf")).use, "refused");
});

test("other kinds keep their old rules", () => {
  assert.equal(planFile("product", file("bottle.mp4", "video/mp4")).use, "as-is");
  assert.equal(planFile("music", file("song.mp3", "audio/mpeg")).use, "as-is");
  assert.equal(planFile("music", file("notes.pdf", "application/pdf")).use, "refused");
});
