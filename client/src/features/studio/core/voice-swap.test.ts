import assert from "node:assert/strict";
import { test } from "node:test";

import { serverLongVideoSchema } from "./server-long-video.ts";
import { ownVoiceClips, voiceProgress } from "./voice-swap.ts";

const A = "50000000-0000-4000-8000-000000000005";
const B = "60000000-0000-4000-8000-000000000006";

const video = (parts: readonly Record<string, unknown>[]) =>
  serverLongVideoSchema.parse({ id: "20000000-0000-4000-8000-000000000002", state: "completed", progress: 100, parts: parts.map((part) => ({ state: "completed", seconds: 8, ...part })) });

test("a video with no clip being swapped shows no bar", () => {
  assert.deepEqual(voiceProgress(null), { cloning: 0, done: 0, percent: 0 });
  assert.equal(voiceProgress(video([{ media_id: A }, { media_id: B }])).cloning, 0);
});

test("the bar counts clips and never sits empty while one is being cloned", () => {
  assert.deepEqual(voiceProgress(video([{ media_id: A, voice: "cloning" }, { media_id: B, voice: "cloning" }])), { cloning: 2, done: 0, percent: 8 });
  assert.deepEqual(voiceProgress(video([{ media_id: A, voice: "done" }, { media_id: B, voice: "cloning" }])), { cloning: 1, done: 1, percent: 50 });
});

test("only a saved clip whose own voice is ready is loaded again", () => {
  assert.deepEqual(ownVoiceClips(video([{ media_id: A, voice: "done" }, { media_id: B, voice: "cloning" }, { voice: "done" }])), [A]);
});

test("a voice state this page does not know is read as none, not as a failed video", () => {
  assert.equal(video([{ media_id: A, voice: "failed" }]).parts[0]?.voice, undefined);
});
