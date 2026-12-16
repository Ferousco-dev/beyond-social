import assert from "node:assert/strict";
import { test } from "node:test";

import { withOpening, type OpeningSource } from "./openings.ts";
import { usableShots } from "./shot-plan.ts";

const values: OpeningSource = {
  hook: "Dry skin by noon?",
  shots: [
    { seconds: 3, beat: "hook", framing: "close-up", action: "Ada pats dry cheeks", says: "Dry skin by noon?" },
    { seconds: 7, beat: "product", framing: "detail", action: "Two drops on her fingertips", says: "Two drops every morning fixes it." },
  ],
  continuity: "",
  seconds: 10,
  scenes: "Ada pats dry cheeks\nTwo drops on her fingertips",
  dialogue: "Dry skin by noon? Two drops every morning fixes it.",
  cta: "",
  visualStyle: "",
  camera: "",
  environment: "",
  language: "",
  product: "",
  openings: [{ hook: "My dry patches? Gone.", action: "Close-up of a glowing cheek", says: "My dry patches? Gone." }],
};

test("another opening replaces the first shot and its words, and the plan still holds", () => {
  const opening = values.openings[0];
  assert.ok(opening);
  const next = withOpening(values, opening);
  assert.ok(next);
  assert.equal(next.hook, "My dry patches? Gone.");
  assert.equal(next.scenes, "Close-up of a glowing cheek\nTwo drops on her fingertips");
  assert.equal(next.dialogue, "My dry patches? Gone. Two drops every morning fixes it.");
  assert.ok(usableShots({ ...values, ...next }), "the swapped plan must still be the one the clip is made from");
});

test("the opening that was in place can be put back", () => {
  const opening = values.openings[0];
  assert.ok(opening);
  const swapped = { ...values, ...withOpening(values, opening) };
  const back = swapped.openings.find((o) => o.hook === "Dry skin by noon?");
  assert.ok(back);
  const restored = withOpening(swapped, back);
  assert.ok(restored);
  assert.equal(restored.dialogue, values.dialogue);
  assert.equal(restored.scenes, values.scenes);
  assert.equal(restored.openings.length, 1);
});

test("once the person edits the scenes, openings no longer apply", () => {
  const opening = values.openings[0];
  assert.ok(opening);
  assert.equal(withOpening({ ...values, scenes: "Something I wrote\nTwo drops on her fingertips" }, opening), null);
});

test("an opening that would no longer fit the length or the plan is not offered", () => {
  const long = { hook: "Long", action: "Ada talks", says: Array.from({ length: 30 }, (_, i) => `word${i}`).join(" ") };
  assert.equal(withOpening({ ...values, openings: [long] }, long), null);
  const twoLines = { hook: "Two lines", action: "Ada waves\nthen smiles", says: "Hi there friend." };
  const next = withOpening({ ...values, openings: [twoLines] }, twoLines);
  assert.ok(next, "line breaks in an action are folded into one scene line");
  assert.equal(next.scenes.split("\n").length, 2);
});
