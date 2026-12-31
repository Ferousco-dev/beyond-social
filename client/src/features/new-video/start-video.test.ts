import assert from "node:assert/strict";
import { test } from "node:test";

import { MAX_GROUP_PLACES } from "../asset-library/group-video.ts";
import { boxStart, filledFrom, followAsset, fromAssets, isIn, withNew, goesOnAfterSetup, lengthText, LENGTH_STOPS, LONGEST, offered, startCard, stopFor, togglePick, peopleIn, UNSORTED_ID, wholeAsset, withOnlyPerson, withPerson, withSaved, withSavedVoice, type BoxFile } from "./start-video.ts";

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

test("everything saved can go in a video, and an empty asset is never offered", () => {
  const filed = (item: BoxFile, group_id: string | null) => ({ ...item, group_id });
  const alvin = filed(file("alvin", "face"), null);
  const yx = filed(file("yx", "face"), null);
  const spoken = filed(file("voice", "voice", "audio"), null);
  const living = filed(file("Living room", "environment"), "sengkang");
  const loose = filed(file("Kitchen 2", "environment"), null);
  const plant = filed(file("plant", "face", "image", false), null);
  const files = [alvin, yx, plant, spoken, living, loose];
  const cards = [
    { group: { id: "avatar001" }, items: [] },
    { group: { id: "sengkang" }, items: [living] },
  ];
  const shown = offered(cards, files, { id: UNSORTED_ID });
  assert.deepEqual(shown.map((card) => [card.group.id, ...card.items.map((item) => item.id)]), [["sengkang", "Living room"], [UNSORTED_ID, "Kitchen 2"]]);
  assert.equal(startCard(shown, null)?.group.id, "sengkang");
  assert.equal(startCard(shown, UNSORTED_ID)?.group.id, UNSORTED_ID);
  assert.equal(startCard(offered([], [loose], { id: UNSORTED_ID }), null)?.group.id, UNSORTED_ID);
  assert.equal(startCard([...shown, { group: { id: "second" }, items: [loose] }], null), undefined);
  const ids = (picked: readonly BoxFile[]) => picked.map((item) => item.id).sort();
  assert.deepEqual(ids(withPerson([living], alvin, files)), ["Living room", "alvin"], "two people and one voice: nothing says whose it is");
  assert.deepEqual(ids(withSavedVoice([living, alvin], files)), ["Living room", "alvin"]);
  assert.deepEqual(ids(withSavedVoice([living], files)), ["Living room"]);
  const two = [...files, filed(file("second voice", "voice", "audio"), "elsewhere")];
  assert.deepEqual(ids(withPerson([living], filed(file("Bola", "face"), "b"), two)), ["Bola", "Living room"]);
});

test("with two people and two voices saved, nobody is given another person's voice", () => {
  const bola = file("Bola", "face");
  const bolaVoice = file("Bola voice", "voice", "audio");
  const everyone = [face, voice, bola, bolaVoice, room];
  assert.deepEqual(filledFrom(everyone, everyone).map((item) => item.id), ["Kitchen"]);
  assert.deepEqual(withPerson([room], bola, everyone).map((item) => item.id), ["Kitchen", "Bola"]);
  assert.deepEqual(withPerson([room, face, voice], bola, everyone).map((item) => item.id), ["Kitchen", "Bola"]);
  assert.deepEqual(withPerson([room, face, voice], face, everyone).map((item) => item.id), ["Kitchen", "Ada voice", "Ada"]);
});

test("one person with one voice still fills the box by itself", () => {
  const saved = [face, voice, room];
  assert.deepEqual(filledFrom(saved, saved).map((item) => item.id).sort(), ["Ada", "Ada voice", "Kitchen"]);
});

test("a saved photo or voice picked in Import takes the place of the one in the video", () => {
  const ben = file("Ben", "face");
  const deep = file("Deep voice", "voice", "audio");
  const files = [face, voice, ben, deep, room];
  assert.deepEqual(withSaved([room], face, [face, voice, room]).map((item) => item.id), ["Kitchen", "Ada", "Ada voice"], "one person and one voice: the person brings the voice");
  assert.deepEqual(withSaved([room, face, voice], deep, files).map((item) => item.id), ["Kitchen", "Ada", "Deep voice"], "a picked voice replaces the voice and keeps the person");
  assert.deepEqual(withSaved([room, face, deep], ben, files).filter((item) => item.kind === "face").map((item) => item.id), ["Ben"], "there is only ever one person");
  assert.deepEqual(withSaved([room], file("No tick", "face", "image", false), files), [room], "a photo nobody agreed to is never put in");
  assert.deepEqual(withSaved([room, face], room, files), [room, face], "only a photo of a person or a voice is picked here");
});

test("what was ticked in Assets fills the box, with the only person and their voice", () => {
  const files = [
    { id: "me", kind: "face" as const, label: "Me", file_kind: "image", consent_at: "x", group_id: "p" },
    { id: "spoken", kind: "voice" as const, label: "Voice", file_kind: "audio", consent_at: "x", group_id: "p" },
    { id: "hall", kind: "environment" as const, label: "Hall", file_kind: "image", consent_at: null, group_id: "one" },
    { id: "room", kind: "environment" as const, label: "Room", file_kind: "image", consent_at: null, group_id: "two" },
  ];
  assert.deepEqual(fromAssets(["room", "hall", "gone", "room"], files).map((item) => item.id), ["room", "hall", "me", "spoken"]);
  const loose = files.filter((item) => item.kind === "environment");
  assert.equal(startCard([{ group: { id: UNSORTED_ID }, items: loose }], null), undefined, "photos of two imports are never mixed by themselves");
  const one = loose.map((item) => ({ ...item, group_id: "one" }));
  assert.equal(startCard([{ group: { id: UNSORTED_ID }, items: one }], null)?.group.id, UNSORTED_ID);
  assert.equal(startCard([{ group: { id: UNSORTED_ID }, items: loose.map((item) => ({ ...item, group_id: null })) }], null), undefined, "nothing says two photos added on the shelf are one home");
});

test("a picture saved twice is one pick, and importing it again never takes it out", () => {
  const copy = (id: string, group_id: string) => ({ id, kind: "environment" as const, label: id, file_kind: "image", consent_at: null, file_key: "IMG_1.jpg:9", group_id });
  const mine = copy("mine", "home");
  const brought = copy("brought", "import");
  assert.deepEqual(withNew([mine], brought), [brought]);
  assert.equal(isIn([brought], mine), true);
  assert.deepEqual(wholeAsset([brought, mine]), [brought]);
  assert.deepEqual(togglePick([brought], mine), []);
  assert.deepEqual(fromAssets(["mine", "brought"], [mine, brought]), [mine]);
});
