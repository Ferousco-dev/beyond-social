import assert from "node:assert/strict";
import { test } from "node:test";

import { partCount, partSeconds, partsFromPlan, pictureFor, planLongVideo, planShots, shareOut, shortestForPictures, shortestForShots, spokenPrompt, wordsOf } from "./long-video.ts";

test("a long video is cut into clips of at most 15 seconds that add up to the total", () => {
  for (const total of [16, 30, 45, 60, 90, 120, 179, 180]) {
    const parts = partSeconds(total);
    assert.equal(parts.length, partCount(total));
    assert.equal(parts.reduce((a, b) => a + b, 0), total);
    assert.ok(parts.every((seconds) => seconds >= 5 && seconds <= 15), `${total}: ${parts.join(",")}`);
  }
});

test("nothing longer than three minutes is planned", () => {
  assert.equal(partSeconds(999).reduce((a, b) => a + b, 0), 180);
  assert.equal(partCount(999), 12);
});

test("sentences are shared out in order, none split", () => {
  const story = "One is first. Two is second. Three is third. Four is fourth. Five is fifth. Six is sixth.";
  const shares = shareOut(story, 3);
  assert.equal(shares.length, 3);
  assert.equal(shares.join(" "), story);
  assert.ok(shares.every((share) => share.endsWith(".")));
});

test("with no script every clip still gets its own place in the story", () => {
  const plan = planLongVideo({ setting: "A kitchen, morning light.", story: "", totalSeconds: 45 });
  assert.equal(plan.length, 3);
  assert.match(plan[0]?.prompt ?? "", /the opening/);
  assert.match(plan[1]?.prompt ?? "", /the middle/);
  assert.match(plan[2]?.prompt ?? "", /the closing/);
  assert.ok(plan.every((part) => part.prompt.includes("A kitchen, morning light.")));
});

test("every clip prompt stays inside the generator's limit", () => {
  const story = Array.from({ length: 400 }, (_, i) => `Sentence number ${i} says something useful.`).join(" ");
  const plan = planLongVideo({ setting: "x".repeat(600), story, totalSeconds: 180 });
  assert.equal(plan.length, 12);
  assert.ok(plan.every((part) => Array.from(part.prompt).length <= 2300));
});

test("planned parts keep their place in the video, the shared look, and what each one shows and says", () => {
  const parts = partsFromPlan("Ada, 40, in her bakery", [
    { shows: "Ada smiles at the camera", says: "Hi, I'm Ada.", talk: true },
    { shows: "Dough being folded", says: "", talk: false },
  ], [10, 10]);
  assert.equal(parts.length, 2);
  assert.match(parts[0]?.prompt ?? "", /Part 1 of 2/);
  assert.match(parts[0]?.prompt ?? "", /Ada, 40, in her bakery/);
  assert.match(parts[0]?.prompt ?? "", /Ada smiles at the camera/);
  assert.equal(parts[0]?.says, "Hi, I'm Ada.");
  assert.equal(parts[0]?.talk, true);
  assert.equal(parts[1]?.seconds, 10);
  assert.doesNotMatch(parts[1]?.prompt ?? "", /says/i);
});

test("a custom length splits into clips of at most 15 s that add up exactly", () => {
  for (const total of [16, 22, 45, 77, 179]) {
    const parts = partSeconds(total);
    assert.equal(parts.reduce((sum, part) => sum + part, 0), total, String(total));
    assert.ok(parts.every((part) => part >= 5 && part <= 15), `${total}: ${parts.join(",")}`);
  }
});

test("several pictures get a clip each, never shorter than 5 seconds", () => {
  assert.deepEqual(partSeconds(40, 8), [5, 5, 5, 5, 5, 5, 5, 5]);
  assert.deepEqual(partSeconds(10, 2), [5, 5]);
  assert.deepEqual(partSeconds(12, 3), [6, 6], "12 s holds two clips of at least 5 s, not three");
  assert.equal(partSeconds(60, 2).length, 4, "a long video keeps its 15-second limit per clip");
  assert.equal(shortestForPictures(8), 40);

  const photos = ["kitchen", "lounge", "garden"];
  assert.deepEqual([0, 1, 2].map((index) => pictureFor(index, 3, photos)), photos);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((index) => pictureFor(index, 6, photos)), ["kitchen", "kitchen", "lounge", "lounge", "garden", "garden"]);
  assert.equal(pictureFor(0, 3, []), undefined);
});

test("clips from their own pictures are not told to keep the same place", () => {
  const own = planLongVideo({ setting: "", story: "A house tour", totalSeconds: 10, pictures: 2 });
  assert.equal(own.length, 2);
  assert.ok(own.every((part) => !part.prompt.includes("same person, clothes, place")));
  const shared = planLongVideo({ setting: "", story: "A house tour", totalSeconds: 30 });
  assert.ok(shared.every((part) => part.prompt.includes("same person, clothes, place")));
});

test("the person's own footage plays as it is, in its place, and pictures share the rest", () => {
  const shots = [{ mediaId: "front" }, { mediaId: "walk", footageSeconds: 12.6 }, { mediaId: "garden" }];
  const parts = planShots(30, shots);
  assert.deepEqual(
    parts.map((part) => [part.mediaId, part.seconds, part.footage]),
    [
      ["front", 9, false],
      ["walk", 12, true],
      ["garden", 9, false],
    ],
  );
  assert.equal(parts[1]?.sourceSeconds, 12.6, "the whole footage stays available to stretch in the editor");
  assert.equal(shortestForShots(shots), 22);
});

test("long footage plays all of it, in pieces of up to 15 seconds, and short footage is left out", () => {
  const parts = planShots(20, [{ mediaId: "tour", footageSeconds: 40.4 }, { mediaId: "blink", footageSeconds: 2 }]);
  assert.deepEqual(
    parts.map((part) => [part.mediaId, part.seconds, part.trimIn, part.footage]),
    [
      ["tour", 14, 0, true],
      ["tour", 13, 14, true],
      ["tour", 13, 27, true],
      [undefined, 5, undefined, false],
    ],
    "the whole 40 s tour plays in order; 2 s of footage is too short to play and a video cannot start an AI clip, so it is left out",
  );
  assert.ok(parts.filter((part) => part.footage).every((part) => part.sourceSeconds === 40.4));
});

test("footage alone still gets one AI clip to close, so there is something to make", () => {
  const parts = planShots(10, [{ mediaId: "tour", footageSeconds: 8 }]);
  assert.deepEqual(
    parts.map((part) => [part.mediaId ?? "", part.seconds, part.footage]),
    [
      ["tour", 8, true],
      ["", 5, false],
    ],
  );
  assert.equal(shortestForShots([{ mediaId: "tour", footageSeconds: 8 }]), 13);
});

test("a planned part carries its short cuts, and a part said to the camera stays one take", () => {
  const parts = partsFromPlan(
    "Ada, 40, in her bakery",
    [
      { shows: "Ada smiles at the camera", says: "Hi, I'm Ada.", talk: true, cuts: [{ shows: "Her face", seconds: 5 }, { shows: "Her hands", seconds: 5 }] },
      { shows: "Bread being made", says: "", talk: false, cuts: [{ shows: " Hands fold the dough ", seconds: 4 }, { shows: "The loaf goes in the oven", seconds: 3 }, { shows: "Steam from a torn crust", seconds: 5 }] },
      { shows: "The shop front", says: "", talk: false, cuts: [{ shows: "The door", seconds: 4 }, { shows: "The sign", seconds: 9 }] },
      { shows: "The street", says: "", talk: false },
    ],
    [10, 12, 13, 10],
  );
  assert.equal(parts[0]?.shots, undefined);
  assert.deepEqual(parts[1]?.shots, [
    { prompt: "Hands fold the dough", seconds: 4 },
    { prompt: "The loaf goes in the oven", seconds: 3 },
    { prompt: "Steam from a torn crust", seconds: 5 },
  ]);
  assert.equal(parts[2]?.shots, undefined, "a cut held for 9 seconds is not a short cut, so the part is one take");
  assert.equal(parts[3]?.shots, undefined);
});

test("a part with words is said by the person in the clip itself, with no voice bought apart from it", () => {
  assert.deepEqual(wordsOf({ says: "  Put your phone away.  " }), { says: "Put your phone away.", talk: true, spoken: true });
  assert.deepEqual(wordsOf({ says: "   " }), { says: "", talk: false });
  assert.deepEqual(wordsOf({}), {});
  assert.equal("voiceKey" in wordsOf({ says: "Hello." }), false);
});

test("a spoken part is filmed from what it shows and its own words, word for word", () => {
  assert.equal(spokenPrompt(" Ada at her desk \n", "Can't focus  at home?\nTry this."), "Ada at her desk\nSays: Can't focus at home? Try this.");
});
