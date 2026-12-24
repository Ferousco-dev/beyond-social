import assert from "node:assert/strict";
import { test } from "node:test";

import { handoverBody, mergeServerParts, partsChanged, type ServerLongVideo } from "./server-long-video.ts";
import { type LongPart, type ProjectGeneration } from "./types.ts";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const parts: LongPart[] = [
  { key: id(1), prompt: "Kitchen", seconds: 5, state: "completed", mediaId: id(11) },
  { key: id(2), prompt: "Garden", seconds: 5, state: "running", jobId: id(12) },
  { key: id(3), prompt: "Hall", seconds: 5, state: "failed", says: "Welcome.", voiceKey: id(4), message: "It failed" },
  { key: id(5), prompt: "Your own footage", seconds: 10, state: "completed", mediaId: id(15), sourceSeconds: 30, trimIn: 10 },
];
const generation: ProjectGeneration = { jobId: id(12), script: "x", state: "running", generator: "long", aspectRatio: "9:16", parts, notifyEmail: true };

test("a handed-over video keeps its keys so a started part is not paid for twice", () => {
  let n = 100;
  const body = handoverBody(id(99), generation, () => id(n++));
  assert.equal(body.parts[1]?.key, id(2));
  assert.equal(body.parts[0]?.media_id, id(11));
  assert.equal(body.notify_email, true);
});

test("a failed part is handed over with fresh keys and no files, so it is made again", () => {
  let n = 100;
  const body = handoverBody(id(99), generation, () => id(n++));
  const failed = body.parts[2];
  assert.ok(failed && failed.key !== id(3) && failed.voice_key !== id(4));
  assert.equal(failed?.media_id, undefined);
});

test("footage is handed over with where it starts", () => {
  const body = handoverBody(id(99), generation, () => id(100));
  assert.equal(body.parts[3]?.source_seconds, 30);
  assert.equal(body.parts[3]?.trim_in, 10);
});

test("the server's finished clips land on the right parts, and quiet retries leave no fault note", () => {
  const server: ServerLongVideo = {
    id: id(50),
    state: "running",
    progress: 50,
    parts: [
      { state: "completed", seconds: 5, media_id: id(11) },
      { state: "completed", seconds: 8, media_id: id(21) },
      { state: "running", seconds: 5 },
      { state: "completed", seconds: 10, media_id: id(15) },
    ],
  };
  const merged = mergeServerParts(parts, server);
  assert.equal(merged[1]?.mediaId, id(21));
  assert.equal(merged[1]?.seconds, 8);
  assert.equal(merged[1]?.state, "completed");
  assert.equal(merged[2]?.mediaId, undefined);
  assert.ok(partsChanged(parts, merged));
  assert.equal(partsChanged(merged, mergeServerParts(merged, server)), false);
});

test("a part planned as short cuts is handed over with them", () => {
  const cut: LongPart = { key: id(7), prompt: "Bread being made", seconds: 7, state: "pending", shots: [{ prompt: "Hands fold the dough", seconds: 4 }, { prompt: "The loaf goes in the oven", seconds: 3 }] };
  const body = handoverBody(id(99), { ...generation, parts: [cut, ...parts] }, () => id(200));
  assert.deepEqual(body.parts[0]?.shots, cut.shots);
  assert.equal(body.parts[1]?.shots, undefined);
});

test("a part riding on a voice take is told so by the server and says so when handed back", () => {
  const voiced: LongPart[] = [
    { key: id(1), prompt: "Bakery", seconds: 5, state: "running", says: "Meet Ada.", voiceKey: id(2) },
    { key: id(3), prompt: "Oven", seconds: 5, state: "running", says: "She bakes.", voiceKey: id(4) },
  ];
  const server: ServerLongVideo = {
    id: id(50), state: "running", progress: 50,
    parts: [
      { state: "completed", seconds: 5, media_id: id(21), voice_media_id: id(22) },
      { state: "completed", seconds: 5, media_id: id(23), in_take: true },
    ],
  };
  const merged = mergeServerParts(voiced, server);
  assert.equal(merged[1]?.inTake, true);
  assert.equal(merged[0]?.inTake, undefined);
  assert.equal(partsChanged(voiced, merged), true);
  const body = handoverBody(id(99), { ...generation, parts: merged }, () => id(100));
  assert.equal(body.parts[1]?.in_take, true);
  assert.equal(body.parts[0]?.in_take, undefined);
});

test("a part's picked person is handed over with it, so the server keeps them in that part", () => {
  const picked: LongPart[] = [
    { key: id(1), prompt: "Ada says hello", seconds: 5, state: "pending", imageMediaId: id(21), personMediaId: id(21) },
    { key: id(2), prompt: "The soap on a shelf", seconds: 5, state: "pending", imageMediaId: id(22), personMediaId: id(21) },
    { key: id(3), prompt: "Your own footage", seconds: 10, state: "completed", mediaId: id(15), sourceSeconds: 10 },
  ];
  const body = handoverBody(id(99), { ...generation, parts: picked }, () => id(100));
  assert.equal(body.parts[0]?.person_media_id, id(21));
  assert.equal(body.parts[1]?.person_media_id, id(21), "the product part keeps the person too");
  assert.equal(body.parts[1]?.image_media_id, id(22));
  assert.equal(body.parts[2]?.person_media_id, undefined);
});

test("a spoken part is handed over as spoken with no voice key, so the server films it and records no voice", () => {
  const spoken: LongPart = { key: id(7), prompt: "Ada at her desk", seconds: 8, state: "pending", says: "Try this.", talk: true, spoken: true, voiceKey: id(8) };
  const body = handoverBody(id(99), { ...generation, parts: [spoken, { ...spoken, key: id(9), state: "failed" }] }, () => id(300));
  for (const part of body.parts) {
    assert.equal(part.spoken, true);
    assert.equal(part.talk, true);
    assert.equal("voice_key" in part, false);
  }
  assert.equal(handoverBody(id(99), generation, () => id(300)).parts.some((part) => "spoken" in part), false);
});

test("a person's recording is handed over only with a spoken part that keeps the person", () => {
  const spoken: LongPart = { key: id(7), prompt: "Ada at her desk", seconds: 8, state: "pending", says: "Try this.", talk: true, spoken: true, personMediaId: id(20), personVoiceMediaId: id(21) };
  const silent: LongPart = { key: id(9), prompt: "The desk", seconds: 8, state: "pending", personMediaId: id(20), personVoiceMediaId: id(21) };
  const alone: LongPart = { ...spoken, key: id(10), personMediaId: undefined };
  const [first, second, third] = handoverBody(id(99), { ...generation, parts: [spoken, silent, alone] }, () => id(300)).parts;
  assert.equal(first?.person_voice_media_id, id(21));
  assert.equal(second !== undefined && "person_voice_media_id" in second, false);
  assert.equal(third !== undefined && "person_voice_media_id" in third, false);
});
