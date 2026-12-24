import assert from "node:assert/strict";
import { test } from "node:test";

import { mostPartsCost, tourCost } from "./part-cost.ts";

test("a long video that may speak is priced with its voice and lip-sync", () => {
  assert.equal(mostPartsCost([30, 30], [15, 15], 4, 2), 2 * (2 + 60), "lip-sync is dearer than the clip here");
  assert.equal(mostPartsCost([90], [10], 4, 2), 2 + 90, "the clip is dearer here");
});

test("the most it can cost is never below the clips alone", () => {
  const scenes = [12, 40, 25];
  assert.ok(mostPartsCost(scenes, [5, 10, 7], 4, 2) >= scenes.reduce((a, b) => a + b, 0));
});

test("a tour costs the talking, the voices and one watch of the video, never the person's own footage", () => {
  assert.equal(tourCost([14, 14, 14], 1, { talkSecond: 2, voice: 3, watch: 5 }), 42 * 2 + 3 * 3 + 5);
  assert.equal(tourCost([10], 1, { talkSecond: undefined, voice: 3, watch: 5 }), null, "no price, no promise");
});

test("a part the person speaks in is never quoted below its clip with the sound on", () => {
  assert.equal(mostPartsCost([90, 90], [15, 15], 7, 2, [120, 120]), 240);
  assert.equal(mostPartsCost([120], [15], 7, 2, [120]), 122);
  assert.equal(mostPartsCost([90], [15], 7, 2), 107);
});
