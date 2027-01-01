import assert from "node:assert/strict";
import { test } from "node:test";

import { grainOffset, grainTile, madeByAI } from "./grain.ts";
import { type Item, type Project } from "./types.ts";

test("the grain neither brightens nor darkens a picture, and is the same each time", () => {
  const tile = grainTile();
  const grey = tile.filter((_, index) => index % 4 === 0);
  const mean = grey.reduce((sum, value) => sum + value, 0) / grey.length;
  assert.ok(Math.abs(mean - 128) < 2, String(mean));
  assert.deepEqual(grainTile(), tile);
  assert.notDeepEqual(grainOffset(0), grainOffset(0.05));
  assert.deepEqual(grainOffset(1), grainOffset(1));
});

test("only clips made by AI get grain, never the person's own footage", () => {
  const clip = (id: string): Item => ({ kind: "video", src: `media:${id}` }) as Item;
  const project = { generation: { parts: [{ mediaId: "own", sourceSeconds: 20 }, { mediaId: "made" }] } } as unknown as Project;
  assert.equal(madeByAI(project, clip("made")), true);
  assert.equal(madeByAI(project, clip("own")), false);
  assert.equal(madeByAI(project, clip("uploaded later")), false);
  const added = { assets: [{ src: "media:scene", name: "AI scene", kind: "video", ai: true }, { src: "media:mine", name: "Mine", kind: "video" }] } as unknown as Project;
  assert.equal(madeByAI(added, clip("scene")), true);
  assert.equal(madeByAI(added, clip("mine")), false);
});
