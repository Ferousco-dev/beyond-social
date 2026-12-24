import assert from "node:assert/strict";
import { test } from "node:test";

import { MUSIC_TRACK_ID } from "./music.ts";
import { type Asset, type Item, type Project } from "./types.ts";
import { emptyProject } from "./validate.ts";
import { LEAST_BOOST, LIMIT_KNEE, MOST_BOOST, TARGET_LEVEL, boostFor, boosts, levelOf, listen, nothingHeard, softLimit, speakers } from "./loudness.ts";

const RATE = 16_000;

/** A steady tone whose average level is `level`. */
function tone(level: number, seconds: number): Float32Array {
  const samples = new Float32Array(Math.round(seconds * RATE));
  const peak = level * Math.SQRT2;
  for (let index = 0; index < samples.length; index += 1) samples[index] = peak * Math.sin((2 * Math.PI * 220 * index) / RATE);
  return samples;
}

const media = (kind: "video" | "audio", id: string, src: string, start: number, duration: number, volume = 1): Item => ({ kind, id, src, start, duration, trimIn: 0, sourceDuration: duration, volume });

function project(items: { track: string; item: Item }[], assets: Asset[]): Project {
  const base = emptyProject();
  const tracks = [...base.tracks.map((t) => ({ ...t, items: items.filter((x) => x.track === t.kind).map((x) => x.item) })), { id: MUSIC_TRACK_ID, kind: "audio" as const, items: items.filter((x) => x.track === MUSIC_TRACK_ID).map((x) => x.item) }];
  return { ...base, tracks, assets };
}

const asset = (src: string, kind: "video" | "audio", speech?: boolean): Asset => ({ src, name: src, kind, ...(speech === undefined ? {} : { speech }) });

test("a quiet voice and a loud voice come out at the same level", () => {
  for (const level of [0.03, 0.1, 0.3]) {
    const heard = levelOf(listen(nothingHeard(RATE), tone(level, 2)));
    assert.ok(heard !== null && Math.abs(heard - level) < level * 0.02, `hears ${level}`);
    assert.ok(Math.abs(boostFor(heard) * level - TARGET_LEVEL) < TARGET_LEVEL * 0.02, `${level} lands on the target`);
  }
});

test("pauses between words do not make a voice seem quieter than it is", () => {
  const spoken = tone(0.1, 1);
  const withPauses = new Float32Array(RATE * 4);
  withPauses.set(spoken, 0);
  withPauses.set(spoken, RATE * 3);
  const heard = levelOf(listen(nothingHeard(RATE), withPauses));
  assert.ok(heard !== null && Math.abs(heard - 0.1) < 0.002);
});

test("a sound heard in pieces is judged the same as one heard whole", () => {
  const whole = tone(0.07, 3);
  let heard = nothingHeard(RATE);
  for (let from = 0; from < whole.length; from += 4096) heard = listen(heard, whole.subarray(from, from + 4096));
  const pieces = levelOf(heard);
  const once = levelOf(listen(nothingHeard(RATE), whole));
  assert.ok(pieces !== null && once !== null && Math.abs(pieces - once) < 1e-3);
});

test("too little speech to judge leaves the sound as it is", () => {
  assert.equal(levelOf(listen(nothingHeard(RATE), tone(0.1, 0.2))), null);
  assert.equal(levelOf(listen(nothingHeard(RATE), new Float32Array(RATE * 5))), null);
  assert.equal(boostFor(null), 1);
});

test("a voice is never turned up or down past the limits", () => {
  assert.equal(boostFor(0.0005), MOST_BOOST);
  assert.equal(boostFor(0.9), LEAST_BOOST);
});

test("only unmuted voices are measured: not music, not a room, not a muted talker", () => {
  const p = project(
    [
      { track: MUSIC_TRACK_ID, item: media("audio", "m", "song", 0, 10) },
      { track: "audio", item: media("audio", "v", "voice", 0, 4) },
      { track: "video", item: media("video", "r", "room", 0, 4) },
      { track: "video", item: media("video", "q", "talker", 4, 4, 0) },
    ],
    [asset("song", "audio", true), asset("voice", "audio", true), asset("room", "video"), asset("talker", "video", true)],
  );
  assert.deepEqual(
    speakers(p).map((item) => item.id),
    ["v"],
  );
});

test("each voice gets its own boost, the room is left alone, and music moves with the voices", () => {
  const p = project(
    [
      { track: MUSIC_TRACK_ID, item: media("audio", "m", "song", 0, 10) },
      { track: "audio", item: media("audio", "quiet", "one", 0, 3) },
      { track: "audio", item: media("audio", "loud", "two", 3, 1) },
      { track: "video", item: media("video", "r", "room", 0, 4) },
    ],
    [asset("song", "audio"), asset("one", "audio", true), asset("two", "audio", true), asset("room", "video")],
  );
  const result = boosts(
    p,
    new Map([
      ["quiet", 0.05],
      ["loud", 0.2],
    ]),
  );
  assert.equal(result.get("quiet"), 2);
  assert.equal(result.get("loud"), 0.5);
  assert.equal(result.get("r"), undefined);
  assert.ok(Math.abs(result.get("m")! - (2 * 3 + 0.5 * 1) / 4) < 1e-9, "music follows the voices by how long each one talks");
});

test("with no voice to judge, nothing is changed", () => {
  const p = project([{ track: MUSIC_TRACK_ID, item: media("audio", "m", "song", 0, 10) }], [asset("song", "audio")]);
  assert.equal(boosts(p, new Map()).get("m"), 1);
});

test("peaks are eased under full volume and quiet sound is not touched", () => {
  const samples = new Float32Array([0.1, -0.5, LIMIT_KNEE, 1, -1.5, 3, -8]);
  const before = [...samples];
  softLimit(samples);
  assert.deepEqual([...samples.subarray(0, 3)], before.slice(0, 3));
  for (let index = 3; index < samples.length; index += 1) {
    assert.ok(Math.abs(samples[index]!) <= 1, "never past full volume");
    assert.ok(Math.abs(samples[index]!) > LIMIT_KNEE, "still loud");
    assert.equal(Math.sign(samples[index]!), Math.sign(before[index]!));
  }
  assert.ok(Math.abs(samples[5]!) > Math.abs(samples[4]!), "a louder peak stays the louder one");
});
