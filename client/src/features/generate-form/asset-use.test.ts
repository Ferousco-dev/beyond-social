import assert from "node:assert/strict";
import { test } from "node:test";

import { footageNotes, keptPerson, keptVoice, personPhoto, personVoice, unusedAssetNotes, videoShots, type AssetChoices, type UsableAsset } from "./asset-use.ts";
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
