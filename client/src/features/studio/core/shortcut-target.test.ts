import assert from "node:assert/strict";
import { test } from "node:test";

import { keyBelongsToPage } from "./shortcut-target.ts";

const on = (tag: string, inDialog = false) => ({ tag, editable: false, inDialog });

test("space on a focused button presses the button instead of playing", () => {
  assert.equal(keyBelongsToPage(on("BUTTON"), " "), true);
  assert.equal(keyBelongsToPage(on("A"), " "), true);
});

test("keys inside an open dialog never edit the timeline", () => {
  assert.equal(keyBelongsToPage(on("BUTTON", true), "Backspace"), true);
  assert.equal(keyBelongsToPage(on("DIV", true), "z"), true);
});

test("typing in a field stays in the field", () => {
  assert.equal(keyBelongsToPage(on("INPUT"), "b"), true);
  assert.equal(keyBelongsToPage({ tag: "DIV", editable: true, inDialog: false }, "Backspace"), true);
});

test("on the editor itself the shortcuts still work", () => {
  assert.equal(keyBelongsToPage(on("BODY"), " "), false);
  assert.equal(keyBelongsToPage(on("BUTTON"), "Delete"), false);
});
