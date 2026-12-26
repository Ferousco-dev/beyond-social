import assert from "node:assert/strict";
import { test } from "node:test";

import { autoLength, clipLengths } from "./cuts.ts";
import { piecesOf, type Copied } from "./copy-reference.ts";

const cutAt = (seconds: number, starts: readonly number[]): Copied => ({
  seconds,
  scenes: starts.map((start, index) => ({ start, end: starts[index + 1] ?? seconds, moves: "", presenter: "" })),
});

test("the video is cut where the reference is cut", () => {
  assert.deepEqual(clipLengths(30, 1, cutAt(30, [0, 5, 12, 18, 24])), [5, 7, 6, 6, 6]);
});

test("a cut too soon for the video model joins the one before it", () => {
  assert.deepEqual(clipLengths(20, 1, cutAt(20, [0, 2, 4, 6, 8, 10, 12, 14, 16, 18])), [4, 4, 4, 4, 4]);
  assert.deepEqual(clipLengths(12, 1, cutAt(12, [0, 6, 10])), [6, 6]);
});

test("a longer video repeats the reference's cuts instead of slowing them down", () => {
  assert.deepEqual(clipLengths(30, 1, cutAt(15, [0, 5, 10])), [5, 5, 5, 5, 5, 5]);
  const starts = [0, 1, 2, 3, 4, 5].map((index) => piecesOf(cutAt(15, [0, 5, 10]), [5, 5, 5, 5, 5, 5])[index]?.from);
  assert.deepEqual(starts, [0, 5, 10, 0, 5, 10]);
});

test("a shorter video keeps the reference's shape", () => {
  assert.deepEqual(clipLengths(8, 3, cutAt(30, [0, 10, 20])), [4, 4]);
});

test("every length the person picks is made exactly, in clips the model can make", () => {
  const references = [null, cutAt(30, [0]), cutAt(9, [0, 1, 2, 3, 4, 5, 6, 7, 8]), cutAt(61.7, [0, 3.2, 4.1, 19, 40.5]), cutAt(20, [])];
  for (let total = 5; total <= 180; total += 1) {
    for (const pictures of [1, 3, 12]) {
      for (const copied of references) {
        const lengths = clipLengths(total, pictures, copied);
        assert.equal(lengths.reduce((all, length) => all + length, 0), total);
        assert.ok(lengths.length <= 24 && lengths.every((length) => Number.isInteger(length) && length >= 4 && length <= 15), `${total}: ${lengths.join(",")}`);
        assert.ok(lengths.length >= Math.min(pictures, Math.floor(total / 8)), `${total}: a picture was left out with time to spare`);
      }
    }
  }
});

test("without a reference half a minute is still several clips", () => {
  assert.equal(clipLengths(30, 1, null).length, 5);
});

test("auto follows the reference, makes room for every picture and stops at a minute", () => {
  assert.equal(autoLength(23.4, 3), 23);
  assert.equal(autoLength(6, 5), 20);
  assert.equal(autoLength(170, 2), 60);
});
