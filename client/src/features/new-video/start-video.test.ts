import assert from "node:assert/strict";
import { test } from "node:test";

import { MAX_GROUP_PLACES } from "../asset-library/group-video.ts";
import { assetReference, boxStart, followAsset, goesOnAfterSetup, lengthText, LENGTH_STOPS, LONGEST, stopFor, togglePick, peopleIn, wholeAsset, withOnlyPerson, withPerson, type BoxFile } from "./start-video.ts";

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

test("a video speaks in the voice of the asset it starts with", () => {
  const own = file("Bola voice", "voice", "audio");
  const flat = file("Flat", "environment");
  const shop = file("Shop", "environment");
  const cards = [{ items: [face, voice, room] }, { items: [face, own, flat] }, { items: [face, shop] }];
  const ids = (picked: readonly BoxFile[]) => picked.map((item) => item.id).sort();
  const start = [face, voice, room];
  assert.deepEqual(ids(followAsset([face, voice], [face, voice, flat], cards)), ["Ada", "Bola voice", "Flat"]);
  assert.deepEqual(ids(followAsset([face, voice], [face, voice, shop], cards)), ["Ada", "Shop"]);
  assert.deepEqual(ids(followAsset(start, [...start, flat], cards)), ["Ada", "Ada voice", "Flat", "Kitchen"]);
  assert.deepEqual(ids(followAsset([...start, flat], [face, voice, flat], cards)), ["Ada", "Bola voice", "Flat"]);
  assert.deepEqual(ids(followAsset(start, [face, room], cards)), ["Ada", "Kitchen"]);
});

test("a video follows the reference of the asset it starts with, unless its own footage plays as filmed", () => {
  const flat = file("Flat", "environment");
  const clip = file("Clip", "environment", "video");
  const cards = [{ group: { id: "home" }, items: [face, room, clip] }, { group: { id: "flat" }, items: [face, flat] }];
  const saved = (key: string) => ({ url: "https://www.tiktok.com/@a/video/1", key });
  const groups = [{ id: "home", kind: "", reference: saved("home"), shared_reference: true }, { id: "flat", kind: "", reference: null, shared_reference: false }];
  assert.equal(assetReference([face, room, flat], cards, groups)?.key, "home");
  assert.equal(assetReference([face, flat, room], cards, groups), null);
  assert.equal(assetReference([face, room, clip], cards, groups), null);
});

test("a length left on Auto is not sent as a number", () => {
  const made = boxStart({ wish: "Hi", picked: [face, room], names: [], seconds: null, ratio: "9:16", reference: null });
  assert.ok("idea" in made && !("seconds" in made.idea));
});

test("the slider reaches every length it shows", () => {
  assert.deepEqual([LENGTH_STOPS[0], LENGTH_STOPS.at(-1)], [5, LONGEST]);
  assert.ok(LENGTH_STOPS.every((length, index) => stopFor(length) === index));
});

test("after the setup pages the video carries on for someone who pressed Make video, and only then", () => {
  assert.equal(goesOnAfterSetup("setup", [{ kind: "face" }, { kind: "environment" }]), true);
  assert.equal(goesOnAfterSetup("setup", [{ kind: "face" }]), false);
  assert.equal(goesOnAfterSetup("property", [{ kind: "environment" }]), false);
});

test("an asset with nobody in it never loses the person, and can always be given one", () => {
  const flat = file("Flat", "environment");
  const bola = file("Bola", "face");
  const cards = [{ items: [face, voice, room] }, { items: [flat] }];
  const ids = (picked: readonly BoxFile[]) => picked.map((item) => item.id).sort();
  assert.deepEqual(ids(followAsset([face, voice, room], [face, voice, flat], cards)), ["Ada", "Ada voice", "Flat"]);
  assert.deepEqual(ids(withOnlyPerson([flat], [face, room, flat])), ["Ada", "Flat"]);
  assert.deepEqual(ids(withOnlyPerson([flat], [face, bola, flat])), ["Flat"]);
  assert.deepEqual(ids(peopleIn([face, bola, flat, file("No", "face", "image", false)])), ["Ada", "Bola"]);
  const saved = [{ ...face, group_id: "a" }, { ...voice, group_id: "a" }, { ...flat, group_id: "b" }];
  assert.deepEqual(ids(withPerson([saved[2]!], saved[0]!, saved)), ["Ada", "Ada voice", "Flat"]);
});
