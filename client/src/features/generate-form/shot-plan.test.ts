import assert from "node:assert/strict";
import test from "node:test";

import { MAX_SHOT_CHARS, shotBriefs, usableShots, type PlannedShot, type ShotPlanSource } from "./shot-plan.ts";

const shots: PlannedShot[] = [
  { seconds: 3, beat: "hook", framing: "close-up", action: "Ada pats dry cheeks in the mirror", says: "Dry skin by noon?" },
  { seconds: 4, beat: "product", framing: "detail", action: "Two drops fall onto her fingertips", says: "Two drops every morning fixes it." },
  { seconds: 3, beat: "cta", framing: "medium", action: "She smiles and holds the bottle up", says: "" },
];

const form: ShotPlanSource = {
  shots,
  continuity: "Ada, early 30s, white tee, sunny bathroom",
  seconds: 10,
  scenes: shots.map((shot) => shot.action).join("\n"),
  dialogue: "Dry skin by noon? Two drops every morning fixes it.",
  cta: "Shop now, link in bio",
  visualStyle: "Warm and natural",
  camera: "",
  environment: "Home",
  language: "English",
  product: "Vitamin C serum",
};

test("a plan that still matches the form is made as its cuts", () => {
  assert.equal(usableShots(form)?.length, 3);
});

test("editing the scenes, the words or the length falls back to one shot", () => {
  assert.equal(usableShots({ ...form, scenes: form.scenes.replace("Ada", "Bola") }), null);
  assert.equal(usableShots({ ...form, dialogue: "Something else entirely." }), null);
  assert.equal(usableShots({ ...form, seconds: 15 }), null);
  assert.equal(usableShots({ ...form, shots: null }), null);
  assert.equal(usableShots({ ...form, shots: shots.slice(0, 1), scenes: shots[0]!.action, dialogue: "Dry skin by noon?", seconds: 3 }), null, "one shot is made the old way");
});

test("every cut repeats what stays the same, and the last one says the call to action", () => {
  const briefs = shotBriefs(form, shots)!;
  assert.equal(briefs.length, 3);
  assert.deepEqual(briefs.map((brief) => brief.seconds), [3, 4, 3]);
  for (const brief of briefs) assert.match(brief.prompt, /Same in every shot: Ada, early 30s, white tee, sunny bathroom/u);
  assert.match(briefs[0]!.prompt, /Shot 1 of 3, close-up: Ada pats dry cheeks in the mirror\nSays: Dry skin by noon\?$/u);
  assert.match(briefs[2]!.prompt, /Says: Shop now, link in bio$/u);
  assert.doesNotMatch(briefs[1]!.prompt, /Shop now/u);
});

test("no cut is ever longer than the model takes: shared details give way first", () => {
  const wordy = { ...form, continuity: "x".repeat(300), product: "y".repeat(120), environment: "z".repeat(80) };
  const briefs = shotBriefs(wordy, shots)!;
  for (const brief of briefs) {
    assert.ok(brief.prompt.length <= MAX_SHOT_CHARS, `a cut ran ${brief.prompt.length} characters`);
    assert.match(brief.prompt, /Shot \d of 3/u, "the cut itself is never dropped");
  }
  assert.match(briefs[0]!.prompt, /Same in every shot/u, "continuity is the first shared detail kept");
});

test("a cut whose own words do not fit makes the clip one shot instead of failing", () => {
  const long = shots.map((shot, i) => (i === 1 ? { ...shot, says: "word ".repeat(120).trim() } : shot));
  assert.equal(shotBriefs(form, long), null);
});

test("the picked camera goes in every cut, ahead of the look", () => {
  const briefs = shotBriefs({ ...form, camera: "selfie" }, shots)!;
  for (const brief of briefs) {
    assert.ok(brief.prompt.includes("Camera: selfie"), brief.prompt);
    assert.ok(brief.prompt.indexOf("Camera: selfie") < brief.prompt.indexOf("Warm and natural"), brief.prompt);
  }
  assert.ok(!shotBriefs(form, shots)!.some((brief) => brief.prompt.includes("Camera:")), "the usual phone adds no line");
});
