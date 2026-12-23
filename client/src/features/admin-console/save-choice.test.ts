import assert from "node:assert/strict";
import { test } from "node:test";

import { SAVE_FAILED, sameChoice, settle } from "./save-choice.ts";

test("a save that throws gives a message to show, so the form is never left waiting", async () => {
  const outcome = await settle(async () => {
    throw new Error("Failed to find Server Action");
  });
  assert.deepEqual(outcome, { ok: false, message: SAVE_FAILED });
});

test("a save that answers is passed through as it is", async () => {
  assert.deepEqual(await settle(async () => ({ ok: true })), { ok: true });
  assert.deepEqual(await settle(async () => ({ ok: false, message: "Set a price first." })), { ok: false, message: "Set a price first." });
});

test("picking what is already chosen is not a change", () => {
  const now = { engine: "", autoEngines: ["a"], heroPhotos: true, lipSync: "", voiceModel: "" };
  assert.equal(sameChoice(now, { ...now, autoEngines: ["a"] }), true);
  assert.equal(sameChoice(now, { ...now, lipSync: "omnihuman-2-0" }), false);
});
