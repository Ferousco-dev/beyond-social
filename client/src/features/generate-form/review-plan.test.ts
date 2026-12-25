import assert from "node:assert/strict";
import { test } from "node:test";

import { castChoices, chosenCast, editCut, editSays, editShows, planProblem, type DraftPart } from "./review-plan.ts";

const parts: readonly DraftPart[] = [
  { seconds: 10, shows: "Ada smiles at the camera", says: "Hi, I'm Ada.", talk: true },
  { seconds: 12, shows: "Bread being made", says: "", talk: false, cuts: [{ shows: "Hands fold the dough", seconds: 4 }, { shows: "The loaf goes in the oven", seconds: 3 }, { shows: "Steam from a torn crust", seconds: 5 }] },
];

test("editing one cut changes only that cut", () => {
  const next = editCut(parts, 1, 1, "The oven door closes");
  assert.equal(next[1]?.cuts?.[1]?.shows, "The oven door closes");
  assert.equal(next[1]?.cuts?.[1]?.seconds, 3);
  assert.equal(next[1]?.cuts?.[0]?.shows, "Hands fold the dough");
  assert.equal(next[0], parts[0]);
  assert.equal(parts[1]?.cuts?.[1]?.shows, "The loaf goes in the oven", "the plan that was shown is not changed in place");
});

test("editing the words or the picture of a part changes only that part", () => {
  assert.equal(editSays(parts, 0, "Hello, I'm Ada.")[0]?.says, "Hello, I'm Ada.");
  assert.equal(editShows(parts, 0, "Ada waves")[0]?.shows, "Ada waves");
  assert.equal(editShows(parts, 0, "Ada waves")[1], parts[1]);
});

test("a sound plan has nothing to fix", () => {
  assert.equal(planProblem(parts), null);
});

test("a shot left empty is caught before any credit is spent", () => {
  assert.match(planProblem(editCut(parts, 1, 0, "   ")) ?? "", /Part 2/);
  assert.match(planProblem(editShows(parts, 0, "")) ?? "", /Part 1/);
});

test("more words than a part has time for are caught before any credit is spent", () => {
  const words = Array.from({ length: 40 }, () => "word").join(" ");
  assert.match(planProblem(editSays(parts, 0, words)) ?? "", /Part 1.*22/);
  assert.equal(planProblem(editSays(parts, 0, Array.from({ length: 22 }, () => "word").join(" "))), null);
});

test("a cut over 240 characters is caught, because the video model would lose the end", () => {
  assert.match(planProblem(editCut(parts, 1, 2, "x".repeat(241))) ?? "", /Part 2/);
});

const cast = [
  { id: "a", name: "Mei", look: "Mei, 30s, red coat, a tea shop", aspect_ratio: "9:16", drawn_at: "", scene_url: "https://x/s.jpg", portrait_url: "https://x/p.jpg" },
  { id: "b", name: "Wide Mei", look: "Mei, wide", aspect_ratio: "16:9", drawn_at: "", scene_url: "https://x/s.jpg", portrait_url: "https://x/p.jpg" },
  { id: "c", name: "A bakery", look: "A sunny bakery", aspect_ratio: "9:16", drawn_at: "", scene_url: "https://x/s.jpg", portrait_url: "" },
];

test("only cast with a face, drawn in this video's shape, can be picked", () => {
  assert.deepEqual(castChoices(cast, "9:16").map((member) => member.id), ["a"]);
});

test("the picked cast member is the one whose look the video uses, word for word", () => {
  assert.equal(chosenCast(cast, " Mei, 30s, red coat, a tea shop ", "9:16")?.id, "a");
  assert.equal(chosenCast(cast, "Mei, 30s, blue coat", "9:16"), null);
  assert.equal(chosenCast(cast, "Mei, wide", "9:16"), null);
});

test("a part said to camera holds fewer words than one heard over pictures, so the lips keep up", () => {
  const words = Array.from({ length: 36 }, () => "word").join(" ");
  assert.equal(planProblem([{ seconds: 15, shows: "The kitchen", says: words, talk: false }]), null);
  assert.equal(planProblem([{ seconds: 15, shows: "She talks in the kitchen", says: words, talk: true }]), "Part 1 has too many words for 15 seconds. Keep it to 32.");
});
