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
