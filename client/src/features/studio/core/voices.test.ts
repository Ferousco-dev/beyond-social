import assert from "node:assert/strict";
import { test } from "node:test";

import { addAsset } from "./ops.ts";
import { MUSIC_TRACK_ID } from "./music.ts";
import { type Asset, type Item, type Project } from "./types.ts";
import { emptyProject } from "./validate.ts";
import { DUCK_FADE, DUCK_LEVEL, audioRole, levelPoints, markSpeakers, musicLevel, playLevel, speechSpans } from "./voices.ts";

const media = (kind: "video" | "audio", id: string, src: string, start: number, duration: number, volume = 1): Item => ({
  kind,
  id,
  src,
  start,
  duration,
  trimIn: 0,
  sourceDuration: duration,
  volume,
});

function project(items: { track: string; item: Item }[], assets: Asset[]): Project {
  const base = emptyProject();
  const tracks = [...base.tracks.map((t) => ({ ...t, items: items.filter((x) => x.track === t.kind).map((x) => x.item) })), { id: MUSIC_TRACK_ID, kind: "audio" as const, items: items.filter((x) => x.track === MUSIC_TRACK_ID).map((x) => x.item) }];
  return { ...base, tracks, assets };
}

const asset = (src: string, kind: "video" | "audio", speech?: boolean): Asset => ({ src, name: src, kind, ...(speech === undefined ? {} : { speech }) });

test("each sound on the timeline says what it is", () => {
  const p = project(
    [
      { track: MUSIC_TRACK_ID, item: media("audio", "m", "song", 0, 10) },
      { track: "audio", item: media("audio", "v", "voice", 0, 3) },
      { track: "audio", item: media("audio", "s", "bell", 4, 1) },
    ],
    [asset("song", "audio"), asset("voice", "audio", true), asset("bell", "audio")],
  );
  const [m, v, s] = [p.tracks.at(-1)!.items[0]!, p.tracks.find((t) => t.kind === "audio")!.items[0]!, p.tracks.find((t) => t.kind === "audio")!.items[1]!];
  assert.equal(audioRole(p, MUSIC_TRACK_ID, m), "music");
  assert.equal(audioRole(p, "audio", v), "voice");
  assert.equal(audioRole(p, "audio", s), "sound");
});

test("music dips under speech and comes back after it", () => {
  const spans = [{ start: 2, end: 5 }];
  assert.equal(musicLevel(spans, 0), 1);
  assert.equal(musicLevel(spans, 3), DUCK_LEVEL);
  assert.equal(musicLevel(spans, 6), 1);
  const halfway = musicLevel(spans, 2 - DUCK_FADE / 2);
  assert.ok(halfway > DUCK_LEVEL && halfway < 1, "it fades rather than jumping");
});

test("muted speakers do not dip the music, and close sentences join", () => {
  const p = project(
    [
      { track: "audio", item: media("audio", "a", "voice", 0, 2) },
      { track: "audio", item: media("audio", "b", "voice", 2.2, 2) },
      { track: "video", item: media("video", "c", "talker", 8, 2, 0) },
    ],
    [asset("voice", "audio", true), asset("talker", "video", true)],
  );
  assert.deepEqual(speechSpans(p), [{ start: 0, end: 4.2 }]);
});

test("the export follows the same line as the preview", () => {
  const spans = [{ start: 2, end: 5 }];
  const points = levelPoints(spans, 0, 10);
  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1]!;
    const b = points[index]!;
    const mid = (a.at + b.at) / 2;
    assert.ok(Math.abs(musicLevel(spans, mid) - (a.level + b.level) / 2) < 1e-9, `straight between ${a.at} and ${b.at}`);
  }
});

test("captions mark the clip that talks, not pictures under a voiceover", () => {
  const p = project(
    [
      { track: "video", item: media("video", "a", "talker", 0, 5) },
      { track: "video", item: media("video", "b", "pictures", 5, 5) },
      { track: "audio", item: media("audio", "v", "recording", 5, 5) },
    ],
    [asset("talker", "video"), asset("pictures", "video"), asset("recording", "audio")],
  );
  const marked = markSpeakers(p, [{ start: 1, end: 1.4 }, { start: 6, end: 6.5 }]);
  const speech = Object.fromEntries((marked.assets ?? []).map((a) => [a.src, a.speech === true]));
  assert.deepEqual(speech, { talker: true, pictures: false, recording: true });
});

test("a file made again with a speech mark keeps the mark", () => {
  const first = addAsset(project([], []), asset("avatar", "video"));
  assert.ok(first.ok);
  const again = addAsset(first.value, asset("avatar", "video", true));
  assert.ok(again.ok);
  assert.equal(again.value.assets?.[0]?.speech, true);
});

test("only music dips; a voice and a sound play at their own volume", () => {
  const p = project(
    [
      { track: MUSIC_TRACK_ID, item: media("audio", "m", "song", 0, 10, 0.8) },
      { track: "audio", item: media("audio", "v", "voice", 2, 3) },
      { track: "audio", item: media("audio", "s", "bell", 3, 1, 0.5) },
    ],
    [asset("song", "audio"), asset("voice", "audio", true), asset("bell", "audio")],
  );
  const [music] = p.tracks.at(-1)!.items as [Extract<Item, { kind: "audio" }>];
  const [voice, bell] = p.tracks.find((t) => t.kind === "audio")!.items as Extract<Item, { kind: "audio" }>[];
  assert.ok(Math.abs(playLevel(p, music, 3) - 0.8 * DUCK_LEVEL) < 1e-9);
  assert.equal(playLevel(p, music, 8), 0.8);
  assert.equal(playLevel(p, voice!, 3), 1);
  assert.equal(playLevel(p, bell!, 3), 0.5);
});
