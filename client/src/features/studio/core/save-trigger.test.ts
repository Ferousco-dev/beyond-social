import assert from "node:assert/strict";
import { test } from "node:test";

import { shouldScheduleSave } from "./save-trigger.ts";

const base = { title: "Shoes" };
const before = { id: "before" };
const after = { id: "after" };

test("a drag is not saved while the finger is still down", () => {
  assert.equal(shouldScheduleSave({ ...base, present: after, saved: before, dragging: true }, { ...base, present: before, saved: before, dragging: true }), false);
});

test("letting go of a drag saves what it changed", () => {
  // The last move of the drag already put the new project in place, so letting go changes nothing but the drag itself.
  assert.equal(shouldScheduleSave({ ...base, present: after, saved: before, dragging: false }, { ...base, present: after, saved: before, dragging: true }), true);
});

test("a drag that moved nothing has nothing to save", () => {
  assert.equal(shouldScheduleSave({ ...base, present: before, saved: before, dragging: false }, { ...base, present: before, saved: before, dragging: true }), false);
});

test("an ordinary edit or a new name is saved", () => {
  assert.equal(shouldScheduleSave({ ...base, present: after, saved: before, dragging: false }, { ...base, present: before, saved: before, dragging: false }), true);
  assert.equal(shouldScheduleSave({ title: "Boots", present: before, saved: before, dragging: false }, { ...base, present: before, saved: before, dragging: false }), true);
});

test("a change that touches neither the project nor its name is not saved", () => {
  assert.equal(shouldScheduleSave({ ...base, present: before, saved: before, dragging: false }, { ...base, present: before, saved: before, dragging: false }), false);
});
