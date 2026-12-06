import assert from "node:assert/strict";
import { test } from "node:test";

import { captionsFromWords, spokenWords } from "./captions.ts";
import { addItem, replaceCaptions, trimItem } from "./ops.ts";
import { type Item, type Project, type Result } from "./types.ts";
import { emptyProject } from "./validate.ts";

type Video = Extract<Item, { kind: "video" }>;
type Caption = Extract<Item, { kind: "caption" }>;

const video = (start: number, duration: number): Video => ({ kind: "video", id: "v", start, duration, src: "media/v", trimIn: 0, sourceDuration: 60, volume: 1 });
let counter = 0;
const nextId = (): string => `c${++counter}`;

function must(result: Result<Project>): Project {
  assert.ok(result.ok, result.ok ? "" : result.error);
  return result.value;
}

const caption = (patch: Partial<Caption> = {}): Caption => ({
  kind: "caption",
  id: "cap",
  start: 2,
  duration: 2,
  text: "hello big world",
  words: [
    { text: "hello", start: 0, end: 0.5 },
    { text: "big", start: 0.6, end: 1 },
    { text: "world", start: 1.1, end: 1.8 },
  ],
  style: { preset: "karaoke", color: "#ffffff", highlight: "#ffd400", size: 64, y: 0.8 },
  ...patch,
});

test("a corrected word in a caption is what the video shows", () => {
  const fixed = caption({ text: "hello bright world" });
  assert.deepEqual(spokenWords(fixed).map((w) => w.text), ["hello", "bright", "world"]);
  // The timing of each word stays, so the highlight still follows the voice.
  assert.equal(spokenWords(fixed)[1]?.start, 0.6);
});

test("a caption rewritten with a different number of words keeps its timing across them", () => {
  const rewritten = spokenWords(caption({ text: "hi there my good friend" }));
  assert.deepEqual(rewritten.map((w) => w.text), ["hi", "there", "my", "good", "friend"]);
  assert.equal(rewritten[0]?.start, 0);
  assert.ok(rewritten.every((w, i) => i === 0 || w.start >= rewritten[i - 1]!.start));
  assert.ok((rewritten.at(-1)?.end ?? 0) <= 1.8 + 1e-9);
});

test("plain text is split into words, so a long line can wrap", () => {
  const text: Item = { kind: "text", id: "t", start: 0, duration: 2, text: "a full sentence that is far too long for one line", style: caption().style };
  assert.equal(spokenWords(text).length, 11);
});

test("cleared text draws nothing", () => {
  assert.deepEqual(spokenWords(caption({ text: "   " })), []);
});

test("trimming the start of a caption keeps its words on time", () => {
  let project = must(addItem(emptyProject(), "captions", caption()));
  project = must(trimItem(project, "cap", "start", 2.6));
  const trimmed = project.tracks.find((t) => t.kind === "caption")?.items[0] as Caption;
  // "hello" was over before the new start; "big" now starts at once and "world" half a second later.
  assert.deepEqual(trimmed.words?.map((w) => w.text), ["big", "world"]);
  assert.ok(Math.abs((trimmed.words?.[1]?.start ?? 0) - 0.5) < 1e-9);
});

test("trimming the end of a caption drops the words that no longer show", () => {
  let project = must(addItem(emptyProject(), "captions", caption()));
  project = must(trimItem(project, "cap", "end", 3));
  const trimmed = project.tracks.find((t) => t.kind === "caption")?.items[0] as Caption;
  assert.deepEqual(trimmed.words?.map((w) => w.text), ["hello", "big"]);
});

test("a short sentence right before the next words still gets its caption, and so does the rest", () => {
  const words = [
    { text: "Hi.", start: 1.0, end: 1.2 },
    { text: "there", start: 1.25, end: 1.6 },
    { text: "friend", start: 1.7, end: 2.0 },
  ];
  const captions = captionsFromWords(words, video(0, 10), nextId);
  must(replaceCaptions(emptyProject(), 0, 10, captions));
  assert.deepEqual(captions.map((c) => c.text), ["Hi.", "there friend"]);
});

test("captions never run past the end of their clip", () => {
  const words = [{ text: "last", start: 4.8, end: 4.95 }];
  const captions = captionsFromWords(words, video(0, 5), nextId);
  assert.ok(captions.every((c) => c.start + c.duration <= 5 + 1e-9));
});
