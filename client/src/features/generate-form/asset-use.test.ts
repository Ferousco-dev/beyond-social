import assert from "node:assert/strict";
import { test } from "node:test";

import { footageNotes, isCopying, keptPerson, referenceFor, usesReference, withReference, keptVoice, personPhoto, personVoice, pickedShots, roomOf, roomPhotos, type AssetChoices, type UsableAsset, unusedAssetNotes, videoShots } from "./asset-use.ts";
import { isTalking } from "./types.ts";

const assets: UsableAsset[] = [
  { id: "f", label: "Ada", file_kind: "image" },
  { id: "p", label: "Serum", file_kind: "image" },
  { id: "e", label: "Kitchen", file_kind: "video" },
];
const none: AssetChoices = { speakerMode: "single", faceAssetId: "", voiceAssetId: "", productAssetId: "", environmentAssetId: "" };

test("nothing is said when every pick is used", () => {
  assert.deepEqual(unusedAssetNotes({ ...none, productAssetId: "p" }, assets), []);
  assert.deepEqual(unusedAssetNotes(none, assets), []);
});

test("two pictures each start their own clip, so nothing is left out", () => {
  assert.deepEqual(unusedAssetNotes({ ...none, faceAssetId: "f", productAssetId: "p" }, assets), []);
});

test("a talking video, made when the person has no photo to film from, ignores product and environment", () => {
  const filmed = [...assets, { id: "c", label: "Ada on camera", file_kind: "video" }];
  const notes = unusedAssetNotes({ ...none, faceAssetId: "c", voiceAssetId: "v", productAssetId: "p", environmentAssetId: "e" }, filmed);
  assert.equal(notes.length, 2);
  assert.match(notes[0] ?? "", /talking video/);
});

test("a person's photo picked with their voice is filmed like any clip, so the product and the place are still used", () => {
  assert.deepEqual(unusedAssetNotes({ ...none, faceAssetId: "f", voiceAssetId: "v", productAssetId: "p" }, assets), []);
  const picked = { faceAssetId: "f", voiceAssetId: "v" };
  assert.equal(isTalking({ ...picked, personMediaId: "m-ada" }), false);
  assert.equal(isTalking({ ...picked, personMediaId: "" }), true);
  assert.equal(isTalking({ faceAssetId: "f", voiceAssetId: "", personMediaId: "" }), false);
});

test("the recording sent with a person is the picked voice's own file, and only beside their photo", () => {
  const saved = [
    { id: "v", media_id: "m-voice", file_kind: "audio" },
    { id: "x", media_id: "m-clip", file_kind: "video" },
  ];
  assert.equal(personVoice("m-ada", "v", saved), "m-voice");
  assert.equal(personVoice("", "v", saved), "");
  assert.equal(personVoice("m-ada", "", saved), "");
  assert.equal(personVoice("m-ada", "x", saved), "");
  assert.equal(personVoice("m-ada", "gone", saved), "");
});

test("a conversation ignores product and environment", () => {
  const notes = unusedAssetNotes({ ...none, speakerMode: "conversation", productAssetId: "p" }, assets);
  assert.match(notes[0] ?? "", /conversation/);
});

test("every picked shot plays in order, without repeats, and an attached start picture comes first", () => {
  const shots = [{ mediaId: "kitchen" }, { mediaId: "walk", footageSeconds: 9 }, { mediaId: "kitchen" }, { mediaId: "garden" }];
  assert.deepEqual(
    videoShots({ firstFrameId: "kitchen", assetShots: shots }).map((shot) => shot.mediaId),
    ["kitchen", "walk", "garden"],
  );
  assert.deepEqual(
    videoShots({ firstFrameId: "garden", assetShots: [{ mediaId: "walk", footageSeconds: 9 }, { mediaId: "garden" }] }).map((shot) => shot.mediaId),
    ["walk", "garden"],
    "a place video picked before the first picture keeps its place",
  );
  assert.deepEqual(videoShots({ firstFrameId: "attached", assetShots: [{ mediaId: "kitchen" }] }).map((shot) => shot.mediaId), ["attached", "kitchen"]);
  assert.deepEqual(videoShots({ firstFrameId: "", assetShots: [] }), []);
});

test("a place video is used, other videos are not", () => {
  const withVideos = [...assets, { id: "v", label: "Walk-through", file_kind: "video" }, { id: "pv", label: "Unboxing", file_kind: "video" }];
  assert.deepEqual(unusedAssetNotes({ ...none, environmentAssetId: "v" }, withVideos), []);
  assert.match(unusedAssetNotes({ ...none, productAssetId: "pv" }, withVideos)[0] ?? "", /"Unboxing" is a video/);
});

test("place videos that cannot play say why", () => {
  assert.deepEqual(footageNotes([{ label: "Hall", seconds: 12 }]), []);
  assert.match(footageNotes([{ label: "Blink", seconds: 2 }])[0] ?? "", /"Blink" is under 3 seconds/);
  assert.match(footageNotes([{ label: "Broken", seconds: null }])[0] ?? "", /"Broken" could not be read/);
});

test("a picked person's photo goes with every clip, and a person saved as a video does not", () => {
  const saved = [
    { id: "f", media_id: "m-ada", file_kind: "image" },
    { id: "v", media_id: "m-clip", file_kind: "video" },
  ];
  assert.equal(personPhoto("f", saved), "m-ada");
  assert.equal(personPhoto("v", saved), "");
  assert.equal(personPhoto("", saved), "");
  assert.equal(personPhoto("gone", saved), "");
  assert.deepEqual(keptPerson({ personMediaId: "m-ada" }), { personMediaId: "m-ada" });
  assert.deepEqual(keptPerson({ personMediaId: "" }), {});
});

test("a person's recording goes only with the parts they speak in, and never without the person", () => {
  const picked = { personMediaId: "m-ada", personVoiceMediaId: "m-voice" };
  assert.deepEqual(keptVoice(picked, true), { personVoiceMediaId: "m-voice" });
  assert.deepEqual(keptVoice(picked, false), {});
  assert.deepEqual(keptVoice({ personMediaId: "", personVoiceMediaId: "m-voice" }, true), {});
  assert.deepEqual(keptVoice({ personMediaId: "m-ada", personVoiceMediaId: "" }, true), {});
});

test("picked assets make their shots in order: the face as the person, each picture, and a place video once its length is known", () => {
  const assets = [
    { id: "ada", media_id: "m-ada", kind: "face", file_kind: "image" },
    { id: "kitchen", media_id: "m-kitchen", kind: "environment", file_kind: "image" },
    { id: "walk", media_id: "m-walk", kind: "environment", file_kind: "video" },
    { id: "clip", media_id: "m-clip", kind: "product", file_kind: "video" },
    { id: "voice", media_id: "m-voice", kind: "voice", file_kind: "audio" },
  ];
  const lengths = new Map<string, number | null>([["m-walk", 24]]);
  const shots = pickedShots(["ada", "", "kitchen", "walk", "clip", "voice", "gone"], assets, (id) => lengths.get(id));
  assert.deepEqual(shots, [{ mediaId: "m-ada", person: true }, { mediaId: "m-kitchen" }, { mediaId: "m-walk", footageSeconds: 24 }]);
  assert.deepEqual(pickedShots(["walk"], assets, () => undefined), []);
  assert.deepEqual(pickedShots(["walk"], assets, () => null), []);
});

test("pictures saved under the same room name share one shot, up to the model's limit", () => {
  assert.equal(roomOf("Kitchen, morning light"), "kitchen");
  assert.equal(roomOf("Kitchen 2"), "kitchen");
  assert.equal(roomOf("  Living Room #3 "), "living room");
  assert.equal(roomOf(""), "");
  const place = (id: string, label: string) => ({ id, media_id: `m-${id}`, kind: "environment", file_kind: "image", label });
  const assets = [{ id: "ada", media_id: "m-ada", kind: "face", file_kind: "image", label: "Kitchen" }, place("k1", "Kitchen"), place("bed", "Bedroom"), place("k2", "Kitchen, the island"), place("x", ""), place("y", "")];
  assert.deepEqual(pickedShots(["ada", "k1", "bed", "k2", "k2", "x", "y"], assets, () => undefined), [
    { mediaId: "m-ada", person: true },
    { mediaId: "m-k1", also: ["m-k2"] },
    { mediaId: "m-bed" },
    { mediaId: "m-x" },
    { mediaId: "m-y" },
  ]);
  const many = Array.from({ length: 12 }, (_, index) => place(`h${index}`, `Hall ${index}`));
  const [hall] = pickedShots(many.map((asset) => asset.id), many, () => undefined);
  assert.equal(hall?.also?.length, 7);
});

test("a part is sent its room's other pictures only when a person is picked to film there", () => {
  const shots = [{ mediaId: "m-ada", person: true }, { mediaId: "m-k1", also: ["m-k2"] }, { mediaId: "m-bed" }];
  assert.deepEqual(roomPhotos(shots, "m-k1", "m-ada"), { placeMediaIds: ["m-k2"] });
  assert.deepEqual(roomPhotos(shots, "m-k1", ""), {});
  assert.deepEqual(roomPhotos(shots, "m-bed", "m-ada"), {});
  assert.deepEqual(roomPhotos(shots, undefined, "m-ada"), {});
});

const reference = { personMediaId: "10000000-0000-4000-8000-000000000001", referenceMediaId: "30000000-0000-4000-8000-000000000001", referenceSeconds: 60 };

test("a reference is only used with a picked person", () => {
  assert.equal(usesReference(reference), true);
  assert.equal(usesReference({ ...reference, personMediaId: "" }), false);
  assert.deepEqual(referenceFor({ ...reference, personMediaId: "" }, 10, 30), {});
});

test("each part copies the stretch of the reference that matches where it sits", () => {
  const parts = withReference(reference, [
    { seconds: 10, state: "pending", personMediaId: reference.personMediaId },
    { seconds: 5, state: "completed" },
    { seconds: 15, state: "pending", personMediaId: reference.personMediaId },
  ]);
  assert.equal(parts[0]?.referenceMediaId, reference.referenceMediaId);
  assert.equal(parts[0]?.referenceStart, undefined);
  assert.equal(parts[1]?.referenceMediaId, undefined);
  assert.equal(parts[2]?.referenceStart, 30);
});

test("a reference of unknown length is followed second for second", () => {
  assert.deepEqual(referenceFor({ ...reference, referenceSeconds: 0 }, 8, 30), { referenceMediaId: reference.referenceMediaId, referenceStart: 8 });
});

test("a pasted video shows the short copy form while it is watched and once it can be copied", () => {
  assert.equal(isCopying(true, { referenceMediaId: "" }), true);
  assert.equal(isCopying(false, { referenceMediaId: "1b4e28ba-2fa1-4d3b-a3f5-ef19b5a7633b" }), true);
  assert.equal(isCopying(false, { referenceMediaId: "" }), false);
});
