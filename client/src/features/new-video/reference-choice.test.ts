import assert from "node:assert/strict";
import { test } from "node:test";

import { clock, copyKey, fullPart, partChoice } from "./reference-choice.ts";

const post = { url: "https://www.tiktok.com/@a/video/1" };
const ready = { status: "ready", mediaId: "6f1c1f0e-1111-4111-8111-111111111111", url: "https://cdn/v.mp4" } as const;

test("the whole video is used as it is, with our copy so it is not downloaded twice", () => {
  const choice = partChoice({ post, copy: ready, duration: 178, part: null, length: "same" });
  assert.deepEqual(choice, { url: post.url, mediaId: ready.mediaId, seconds: 178 });
});

test("a chosen part is sent, and the same length means the length of that part", () => {
  const choice = partChoice({ post, copy: ready, duration: 178, part: { start: 12.34, end: 54.06 }, length: "same" });
  assert.deepEqual(choice, { url: post.url, mediaId: ready.mediaId, clipStart: 12.3, clipEnd: 54.1, seconds: 42 });
});

test("letting the AI pick sends no length", () => {
  const choice = partChoice({ post, copy: ready, duration: 60, part: { start: 5, end: 20 }, length: "ai" });
  assert.equal(choice.seconds, undefined);
  assert.equal(choice.clipStart, 5);
});

test("without our copy there is nothing trimmed and no stored file to point at", () => {
  const choice = partChoice({ post, copy: { status: "error", message: "x" }, duration: 60, part: { start: 5, end: 20 }, length: "same" });
  assert.deepEqual(choice, { url: post.url, seconds: 15 });
});

test("a video longer than the server reads is capped, and an unknown length is empty", () => {
  assert.deepEqual(fullPart(900), { start: 0, end: 600 });
  assert.deepEqual(fullPart(null), { start: 0, end: 0 });
});

test("one copy per video per day", () => {
  const day = new Date("2026-12-21T10:00:00Z");
  assert.equal(copyKey({ platform: "tiktok", videoId: "123" }, day), "copy:tiktok:123:2026-12-21");
  assert.notEqual(copyKey({ platform: "tiktok", videoId: "123" }, day), copyKey({ platform: "tiktok", videoId: "123" }, new Date("2026-12-22T10:00:00Z")));
});

test("times read like a clock", () => {
  assert.equal(clock(5), "0:05");
  assert.equal(clock(178.4), "2:58");
  assert.equal(clock(-1), "0:00");
});
