import assert from "node:assert/strict";
import { test } from "node:test";

import { missingParts, retryLongVideo, retryQuestion, shortOfCredits } from "./long-retry.ts";
import { handoverBody } from "./server-long-video.ts";
import { type LongPart, type ProjectGeneration } from "./types.ts";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const parts: LongPart[] = [
  { key: id(1), prompt: "Kitchen", seconds: 5, state: "completed", mediaId: id(11) },
  { key: id(2), prompt: "Garden", seconds: 8, state: "running", jobId: id(12) },
  { key: id(3), prompt: "Hall", seconds: 5, state: "failed", says: "Welcome.", voiceKey: id(4), mediaId: id(13), message: "It failed" },
  { key: id(5), prompt: "Your own footage", seconds: 10, state: "completed", mediaId: id(15), sourceSeconds: 30, trimIn: 10 },
];
const failed: ProjectGeneration = {
  jobId: id(20),
  longVideoId: id(21),
  script: "x",
  state: "failed",
  message: "The video could not be finished.",
  generator: "long",
  startedAt: 5,
  parts,
};

function counter(from: number): () => string {
  let n = from;
  return () => id(n++);
}

test("the missing parts are the ones with no clip, or no voice under it", () => {
  assert.deepEqual(missingParts(parts).map((part) => part.prompt), ["Garden", "Hall"]);
});

test("trying again makes only the missing parts and leaves the finished ones alone", () => {
  const retry = retryLongVideo(failed, counter(100), 9_000);
  assert.ok(retry);
  const next = retry.generation;
  assert.equal(next.state, "running");
  assert.equal(next.message, undefined);
  assert.equal(next.longVideoId, undefined);
  assert.equal(next.startedAt, 9_000);
  assert.deepEqual(next.parts?.[0], parts[0]);
  assert.deepEqual(next.parts?.[3], parts[3]);
  assert.deepEqual(next.parts?.map((part) => part.state), ["completed", "pending", "pending", "completed"]);
  assert.equal(next.parts?.[1]?.jobId, undefined);
  assert.equal(next.parts?.[2]?.mediaId, undefined);
  assert.equal(next.parts?.[2]?.message, undefined);
  assert.deepEqual(retry.dropped, [id(13)]);
});

test("a retry is a new purchase: the video and each missing part get a fresh key", () => {
  const retry = retryLongVideo(failed, counter(100), 0);
  assert.ok(retry);
  const keys = [retry.generation.jobId, ...(retry.generation.parts ?? []).flatMap((part) => [part.key, part.voiceKey ?? ""])];
  for (const old of [id(20), id(2), id(3), id(4)]) assert.ok(!keys.includes(old), old);
  assert.equal(retry.generation.parts?.[0]?.key, id(1));
});

test("the handover of a retry sends the finished clips and the same keys every time it is re-sent", () => {
  const retry = retryLongVideo(failed, counter(100), 0);
  assert.ok(retry);
  const first = handoverBody(id(99), retry.generation, counter(500));
  const again = handoverBody(id(99), retry.generation, counter(600));
  assert.deepEqual(first, again);
  assert.equal(first.parts[0]?.media_id, id(11));
  assert.equal(first.parts[1]?.media_id, undefined);
});

test("a second press starts nothing: the video is already running", () => {
  const retry = retryLongVideo(failed, counter(100), 0);
  assert.ok(retry);
  assert.equal(retryLongVideo(retry.generation, counter(200), 0), null);
});

test("two separate presses on a failed video are two purchases", () => {
  const one = retryLongVideo(failed, counter(100), 0);
  const two = retryLongVideo(failed, counter(200), 0);
  assert.notEqual(one?.generation.jobId, two?.generation.jobId);
});

test("nothing to try again when no part is missing, or it is not a long video", () => {
  const whole = parts.filter((part) => part.prompt === "Kitchen");
  assert.equal(retryLongVideo({ ...failed, parts: whole }, counter(100), 0), null);
  assert.equal(retryLongVideo({ jobId: id(20), script: "x", state: "failed" }, counter(100), 0), null);
});

test("the cost is said before it is spent, and a short balance is said plainly", () => {
  assert.equal(retryQuestion(2, 240, false), "Make the 2 missing parts for 240 credits?");
  assert.equal(retryQuestion(1, 90, true), "Make the missing part for up to 90 credits?");
  assert.equal(shortOfCredits(240, 100), "You need 240 credits and have 100.");
  assert.equal(shortOfCredits(240, 240), null);
  assert.equal(shortOfCredits(240, null), null);
});

