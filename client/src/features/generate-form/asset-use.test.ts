import assert from "node:assert/strict";
import { test } from "node:test";

import { shotPictures, unusedAssetNotes, type AssetChoices, type UsableAsset } from "./asset-use.ts";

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

test("a video asset cannot start a clip", () => {
  const notes = unusedAssetNotes({ ...none, environmentAssetId: "e" }, assets);
  assert.match(notes[0] ?? "", /only pictures/);
});

test("a talking video ignores product and environment", () => {
  const notes = unusedAssetNotes({ ...none, faceAssetId: "f", voiceAssetId: "v", productAssetId: "p", environmentAssetId: "e" }, assets);
  assert.equal(notes.length, 2);
  assert.match(notes[0] ?? "", /talking video/);
});

test("a conversation ignores product and environment", () => {
  const notes = unusedAssetNotes({ ...none, speakerMode: "conversation", productAssetId: "p" }, assets);
  assert.match(notes[0] ?? "", /conversation/);
});

test("every picked picture starts its own clip, in order, without repeats", () => {
  assert.deepEqual(shotPictures({ firstFrameId: "kitchen", shotMediaIds: ["kitchen", "lounge", "garden"] }), ["kitchen", "lounge", "garden"]);
  assert.deepEqual(shotPictures({ firstFrameId: "attached", shotMediaIds: ["kitchen"] }), ["attached", "kitchen"]);
  assert.deepEqual(shotPictures({ firstFrameId: "", shotMediaIds: [] }), []);
});
