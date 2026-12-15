import assert from "node:assert/strict";
import { test } from "node:test";

import { backupChoice } from "./backup-choice.ts";

test("edits from this device come back when nobody saved since", () => {
  assert.equal(backupChoice(3, 3, "mine", "server"), "restore");
});

test("edits made while another tab saved are kept and offered, never thrown away", () => {
  assert.equal(backupChoice(3, 4, "mine", "theirs"), "offer");
});

test("a copy that matches the saved project is cleared", () => {
  assert.equal(backupChoice(3, 4, "same", "same"), "clear");
  assert.equal(backupChoice(3, 3, "same", "same"), "clear");
});
