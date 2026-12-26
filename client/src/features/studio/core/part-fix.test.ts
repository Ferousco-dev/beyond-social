import assert from "node:assert/strict";
import { test } from "node:test";

import { fixCard, fixHref, fixSchema } from "../../asset-library/fix.ts";
import { retryLongVideo } from "./long-retry.ts";
import { partFixes, withSwaps } from "./part-fix.ts";
import type { ServerLongVideo } from "./server-long-video.ts";
import type { LongPart } from "./types.ts";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [face, voice, lounge, kitchen, fresh] = [id(1), id(2), id(3), id(4), id(5)];
const part = (key: number, room: string): LongPart => ({ key: id(key), prompt: "A room", seconds: 4, state: "running", personMediaId: face, personVoiceMediaId: voice, imageMediaId: room });
const parts = [part(10, lounge), part(11, kitchen)];
const server = (fault: "voice" | "photo"): ServerLongVideo => ({ id: id(20), state: "failed", progress: 0, parts: parts.map(() => ({ state: "failed", seconds: 4, fault })) });

test("a refused voice is offered once, with the room that tells which asset it is", () => {
  assert.deepEqual(partFixes(parts, server("voice")), [{ fix: "voice", media: voice, near: lounge }]);
});

test("a refused photo offers the face and each room, since the reason does not say which", () => {
  assert.deepEqual(partFixes(parts, server("photo")).map((one) => one.media), [face, lounge, kitchen]);
});

test("trying again uses the new recording, not the refused one", () => {
  const retry = retryLongVideo({ jobId: id(30), script: "x", state: "failed", generator: "long", parts: withSwaps(parts, { [voice]: fresh }) }, () => id(40), 0);
  assert.deepEqual(retry?.generation.parts?.map((one) => one.personVoiceMediaId), [fresh, fresh]);
  assert.equal(retry?.generation.parts?.[0]?.personMediaId, face);
});

test("a part already made is left as it is", () => {
  const made: LongPart = { ...part(12, lounge), state: "completed" };
  assert.deepEqual(withSwaps([made], { [voice]: fresh, [lounge]: fresh }), [made]);
});

test("a shared voice opens the asset the video was made from", () => {
  const cards = [
    { name: "Other", items: [{ media_id: voice }] },
    { name: "Sunny Apartment", items: [{ media_id: voice }, { media_id: lounge }] },
  ];
  const fix = { fix: "voice", media: voice, near: lounge, project: id(50) } as const;
  assert.equal(fixCard(cards, fix)?.name, "Sunny Apartment");
  assert.deepEqual(fixSchema.parse(Object.fromEntries(new URLSearchParams(fixHref(fix).split("?")[1]))), fix);
});
