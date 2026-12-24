import assert from "node:assert/strict";
import { test } from "node:test";

import { type Asset, type Item, type Project } from "./types.ts";
import { emptyProject } from "./validate.ts";
import { ROOM_FADE, ROOM_LEVEL, ROOM_SECONDS, hasRoom, roomLevel, roomLine, roomTone } from "./room-tone.ts";

const RATE = 48_000;

const media = (kind: "video" | "audio", id: string, src: string, start: number, duration: number, volume = 1): Item => ({ kind, id, src, start, duration, trimIn: 0, sourceDuration: duration, volume });

function project(items: { track: string; item: Item }[], assets: Asset[]): Project {
  const base = emptyProject();
  return { ...base, tracks: base.tracks.map((t) => ({ ...t, items: items.filter((x) => x.track === t.kind).map((x) => x.item) })), assets };
}

const asset = (src: string, kind: "video" | "audio", speech?: boolean): Asset => ({ src, name: src, kind, ...(speech === undefined ? {} : { speech }) });

const level = (samples: Float32Array): number => Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);

const voiced = project(
  [
    { track: "video", item: media("video", "c", "pictures", 0, 20) },
    { track: "audio", item: media("audio", "v", "voice", 4, 6) },
  ],
  [asset("pictures", "video"), asset("voice", "audio", true)],
);

test("the room is quiet, never silent, and the same every time", () => {
  const tone = roomTone(RATE);
  assert.equal(tone.length, ROOM_SECONDS * RATE);
  assert.ok(Math.abs(level(tone) - ROOM_LEVEL) < 1e-6);
  assert.ok(tone.every((sample) => Math.abs(sample) < ROOM_LEVEL * 8), "no spike stands out of the hiss");
  assert.deepEqual(roomTone(RATE).subarray(0, 64), tone.subarray(0, 64));
});

test("the room is even all the way through, so no stretch of it swells or drops", () => {
  const tone = roomTone(RATE);
  for (let second = 0; second < ROOM_SECONDS; second += 1) {
    const heard = level(tone.subarray(second * RATE, (second + 1) * RATE));
    assert.ok(heard > ROOM_LEVEL * 0.6 && heard < ROOM_LEVEL * 1.4, `second ${second} is at ${heard}`);
  }
});

test("the room plays round and round without a click where its end meets its start", () => {
  const tone = roomTone(RATE);
  let widest = 0;
  for (let index = 1; index < tone.length; index += 1) widest = Math.max(widest, Math.abs(tone[index]! - tone[index - 1]!));
  const join = Math.abs(tone[0]! - tone[tone.length - 1]!);
  assert.ok(join <= widest, `the join steps ${join}, no more than the widest step inside it, ${widest}`);
});

test("a video with a voice has a room under all of it, fading at both ends", () => {
  assert.ok(hasRoom(voiced));
  assert.equal(roomLevel(voiced, 0), 0);
  assert.equal(roomLevel(voiced, 1), 1, "it is there before anyone talks");
  assert.equal(roomLevel(voiced, 15), 1, "and after they stop");
  assert.equal(roomLevel(voiced, 20), 0);
  const partWay = roomLevel(voiced, ROOM_FADE / 2);
  assert.ok(partWay > 0.4 && partWay < 0.6);
});

test("a video with no voice, or only a muted one, gets no room", () => {
  const silent = project([{ track: "video", item: media("video", "c", "pictures", 0, 20) }], [asset("pictures", "video")]);
  const muted = project([{ track: "audio", item: media("audio", "v", "voice", 0, 6, 0) }], [asset("voice", "audio", true)]);
  for (const p of [silent, muted]) {
    assert.equal(hasRoom(p), false);
    assert.equal(roomLevel(p, 3), 0);
  }
});

test("the exported room follows the same line as the preview", () => {
  for (const [from, to] of [
    [0, 10],
    [10, 20],
    [0, 20],
  ] as const) {
    const points = roomLine(voiced, from, to);
    for (let index = 1; index < points.length; index += 1) {
      const a = points[index - 1]!;
      const b = points[index]!;
      const mid = (a.at + b.at) / 2;
      assert.ok(Math.abs(roomLevel(voiced, mid) - (a.level + b.level) / 2) < 1e-9, `straight between ${a.at} and ${b.at}`);
    }
  }
});
