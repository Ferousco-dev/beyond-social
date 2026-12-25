import assert from "node:assert/strict";
import { test } from "node:test";

import { linesFrom, swapPicture } from "./lines.ts";
import { filmedLike, lengthOf, piecesOf, startWithin } from "./copy-reference.ts";

const copied = { mediaId: "ref", seconds: 40, scenes: [{ start: 0, end: 9, moves: "Walks in", presenter: "Points left" }, { start: 9, end: 31, moves: "Slow pan", presenter: "Points left" }, { start: 31, end: 40, moves: "Pulls back", presenter: "Points left" }] };

test("each line copies the scene at the same point in the reference, from where that scene starts", () => {
  assert.deepEqual(piecesOf(copied, [5, 10, 5]), [{ from: 0, moves: "Walks in", presenter: "Points left" }, { from: 9, moves: "Slow pan", presenter: "Points left" }, { from: 31, moves: "Pulls back", presenter: "Points left" }]);
});

test("a piece never runs past the end of the reference, and a short one starts at its beginning", () => {
  assert.equal(piecesOf({ ...copied, scenes: [] }, [10, 10, 15])[2]?.from, 22.9);
  assert.equal(piecesOf({ seconds: 6, scenes: [] }, [8, 8])[1]?.from, 0);
});

test("a video whose length was not read is as long as its last scene, and no piece is shown past the end", () => {
  assert.equal(lengthOf(0, copied.scenes), 40);
  assert.equal(lengthOf(12, copied.scenes), 12);
  assert.equal(startWithin(16, 7, 10), 3);
  assert.equal(startWithin(16, 7, 5), 0);
});

test("changing a line's photo keeps the piece of the reference it copies", () => {
  const lines = linesFrom([{ mediaId: "kitchen", seconds: 5, copyFrom: 9 }], [{ shows: "Slow pan", says: "Hi", talk: false }]);
  assert.equal(swapPicture(lines, 0, { mediaId: "bedroom", name: "Bedroom" })[0]?.copyFrom, 9);
});

test("the script writer is told how the reference films each line, and what the person does only when they are in it", () => {
  const piece = { from: 9, moves: "Wide, slow pan left", presenter: "Points at the window" };
  assert.equal(filmedLike("Kitchen", piece, false), "Kitchen. The camera moves like this: Wide, slow pan left.");
  assert.match(filmedLike("Ada", piece, true), /The person moves like this: Points at the window\./u);
  assert.equal(filmedLike("Kitchen", undefined, false), "Kitchen");
});
