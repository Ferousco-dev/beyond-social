import assert from "node:assert/strict";
import { test } from "node:test";

import { NUMBERS, reading, steady, type Spot } from "./track.ts";

const body = (over: Record<number, Spot> = {}): Spot[] => Array.from({ length: 33 }, (_, index) => over[index] ?? { x: 0.5, y: index === 0 ? 0.3 : 0.5, visibility: 0.9 });
const hand = (x: number): Spot[] => Array.from({ length: 21 }, () => ({ x, y: 0.6 }));
const long = (...middle: number[][]): number[][] => [...Array.from({ length: 6 }, () => middle[0] ?? []), ...middle, ...Array.from({ length: 6 }, () => middle.at(-1) ?? [])];
const all = (value: number): number[] => Array.from({ length: NUMBERS }, () => value);

test("a reading keeps the body and hands and leaves the face out", () => {
  const face: Record<number, Spot> = Object.fromEntries([1, 2, 3, 4, 5, 6, 9, 10].map((index) => [index, { x: 0.123, y: 0.123, visibility: 1 }]));
  const got = reading(body(face), []);
  assert.equal(got.length, NUMBERS);
  assert.ok(!got.includes(123));
});

test("each hand goes to the wrist it is on, and a stranger's hand to nobody", () => {
  const got = reading(body({ 15: { x: 0.2, y: 0.6, visibility: 1 }, 16: { x: 0.8, y: 0.6, visibility: 1 } }), [hand(0.79), hand(0.21)]);
  assert.equal(got[30], 210);
  assert.equal(got[72], 790);
  const far = reading(body({ 15: { x: 0.2, y: 0.1, visibility: 1 }, 16: { x: 0.8, y: 0.1, visibility: 1 } }), [hand(0.5)]);
  assert.ok(far.slice(30).every((value) => value === -1));
});

test("what is hidden or outside the picture is left out", () => {
  const got = reading(body({ 27: { x: 0.5, y: 1.2, visibility: 0.9 }, 28: { x: 0.5, y: 0.9, visibility: 0.1 } }), []);
  assert.deepEqual(got.slice(26, 30), [-1, -1, -1, -1]);
  assert.deepEqual(reading(undefined, []), []);
});

test("the bodies the model imagines in an empty room are left out", () => {
  const person = body();
  assert.equal(reading(person, []).length, NUMBERS);
  assert.deepEqual(reading(body({ 0: { x: 0.5, y: 0.46, visibility: 0.9 } }), []), []);
  assert.deepEqual(reading(body({ 0: { x: 0.5, y: 0.6, visibility: 0.9 } }), []), []);
  assert.deepEqual(reading(body({ 0: { x: 0.5, y: 0.3, visibility: 0.2 } }), []), []);
  const flash = [...Array.from({ length: 10 }, () => []), ...Array.from({ length: 5 }, () => all(500)), []];
  assert.ok(steady(flash).every((frame) => frame.length === 0));
});

test("shake is smoothed, a short gap is filled, and a cut stays sharp", () => {
  assert.equal(steady(long(all(500), all(520), all(500)))[7]?.[0], 510);
  assert.equal(steady(long(all(500), all(-1), all(540)))[7]?.[0], 520);
  assert.equal(steady(long(all(100), all(900)))[7]?.[0], 900);
  assert.equal(steady(long(all(100), all(900)))[6]?.[0], 100);
});
