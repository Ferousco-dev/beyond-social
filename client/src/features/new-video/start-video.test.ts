import assert from "node:assert/strict";
import { test } from "node:test";

import { MAX_GROUP_PLACES } from "../asset-library/group-video.ts";
import { boxStart, lengthText, togglePick, wholeAsset, type BoxFile } from "./start-video.ts";

const file = (id: string, kind: BoxFile["kind"], file_kind = "image", consented = true): BoxFile => ({ id, kind, label: id, file_kind, consent_at: consented ? "2026-12-25T00:00:00Z" : null });
const face = file("Ada", "face");
const voice = file("Ada voice", "voice", "audio");
const room = file("Kitchen", "environment");

test("Send hands over the picked files, the words and the length", () => {
  const made = boxStart({ wish: "For young families", picked: [face, voice, room], names: ["YT Home"], seconds: 60, ratio: "16:9", reference: null });
  assert.ok(!("problem" in made));
  assert.deepEqual(made.person, { face: "Ada", voice: "Ada voice", places: ["Kitchen"], name: "Ada", ratio: "16:9" });
  assert.equal(made.idea.seconds, 60);
  assert.match(made.idea.objective, /^This is about YT Home\. For young families/u);
});

test("a reference video leads, and keeps the picked files, the length and the words", () => {
  const made = boxStart({ wish: "", picked: [face, room], names: ["YT Home"], seconds: 30, ratio: "1:1", reference: { key: "k", url: "https://www.tiktok.com/@a/video/1", mediaId: "m" } });
  assert.ok(!("problem" in made));
  assert.deepEqual(made.idea.reference, { key: "k", url: "https://www.tiktok.com/@a/video/1", mediaId: "m" });
  assert.equal(made.idea.seconds, 30);
  assert.match(made.idea.objective, /YT Home/u);
  assert.deepEqual(made.person.places, ["Kitchen"]);
  assert.equal(made.person.ratio, "1:1");
});

test("nothing starts without a person, a place, and words or a reference", () => {
  const base = { wish: "Hi", names: [], seconds: 30, ratio: "9:16" as const, reference: null };
  assert.ok("problem" in boxStart({ ...base, picked: [room] }));
  assert.ok("problem" in boxStart({ ...base, picked: [face] }));
  assert.ok("problem" in boxStart({ ...base, wish: " ", picked: [face, room] }));
});

test("a length reads in words", () => {
  assert.deepEqual([45, 60, 90, 180].map(lengthText), ["45 sec", "1 min", "1 min 30 sec", "3 min"]);
});

test("a video has one face, never one without consent, and no more places than fit", () => {
  const other = file("Bola", "face");
  assert.deepEqual(togglePick([face, room], other), [room, other]);
  assert.deepEqual(togglePick([room], file("No", "face", "image", false)), [room]);
  const many = Array.from({ length: MAX_GROUP_PLACES + 3 }, (_, n) => file(`room ${n}`, "environment"));
  const whole = wholeAsset([face, other, voice, ...many]);
  assert.equal(whole.filter((item) => item.kind === "environment").length, MAX_GROUP_PLACES);
  assert.deepEqual(whole.filter((item) => item.kind === "face"), [face]);
});
