import assert from "node:assert/strict";
import { test } from "node:test";

import { placeLabel, placeNewPlaces } from "./add-place.ts";
import { MAX_SHOTS } from "./types.ts";

const empty = { environmentAssetId: "", moreShots: [], faceAssetId: "", productAssetId: "" };

test("new places fill the empty Place slot first, then become extra place shots", () => {
  assert.deepEqual(placeNewPlaces(empty, ["a", "b", "c"]), {
    environmentAssetId: "a",
    moreShots: [
      { kind: "environment", assetId: "b" },
      { kind: "environment", assetId: "c" },
    ],
  });
  assert.deepEqual(placeNewPlaces({ ...empty, environmentAssetId: "x" }, ["a"]), {
    environmentAssetId: "x",
    moreShots: [{ kind: "environment", assetId: "a" }],
  });
});

test("added places never go past the most pictures one video takes", () => {
  const many = Array.from({ length: 30 }, (_, i) => `p${i}`);
  const placed = placeNewPlaces({ ...empty, faceAssetId: "f" }, many);
  assert.equal(2 + placed.moreShots.length, MAX_SHOTS);
});

test("a place is named from its file", () => {
  assert.equal(placeLabel("living_room-2.jpg", 0), "living room 2");
  assert.equal(placeLabel(".jpg", 1), "Place 2");
});
