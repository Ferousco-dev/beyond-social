import assert from "node:assert/strict";
import { test } from "node:test";

import { basisLine, ideaBrief, lengthLabel, lockedLine, orderIdeas, weekMonday, weekRange } from "./week-plan.ts";

test("an ISO week starts on its Monday, across a new year too", () => {
  assert.equal(weekMonday("2026-W51")?.toISOString(), "2026-12-14T00:00:00.000Z");
  assert.equal(weekMonday("2026-W01")?.toISOString(), "2025-12-29T00:00:00.000Z");
  assert.equal(weekMonday("soon"), null);
});

test("the week reads as a short range, naming both months when it crosses one", () => {
  assert.equal(weekRange(weekMonday("2026-W51")!), "14 to 20 Dec");
  assert.equal(weekRange(weekMonday("2026-W53")!), "28 Dec to 3 Jan");
});

test("today's idea comes first, then the days ahead, then the ones that passed", () => {
  const ideas = [{ day: "Monday" }, { day: "Friday" }, { day: "Wednesday" }, { day: "Tuesday" }, { day: "Sunday" }];
  const wednesday = new Date("2026-12-16T10:00:00Z");
  const ordered = orderIdeas(ideas, "2026-W51", wednesday);
  assert.deepEqual(
    ordered.map((d) => [d.idea.day, d.when]),
    [
      ["Wednesday", "today"],
      ["Friday", "ahead"],
      ["Sunday", "ahead"],
      ["Monday", "earlier"],
      ["Tuesday", "earlier"],
    ],
  );
  assert.equal(ordered[0]?.date.toISOString(), "2026-12-16T00:00:00.000Z");
});

test("a plan from another week has nothing marked as today or passed", () => {
  const ordered = orderIdeas([{ day: "Monday" }, { day: "Sunday" }], "2026-W50", new Date("2026-12-16T10:00:00Z"));
  assert.deepEqual(ordered.map((d) => d.when), ["ahead", "ahead"]);
});

test("a new person is told the ideas get better; others are told what the ideas used", () => {
  assert.match(basisLine({ videos: 0, posts: 0 }), /better these ideas get/u);
  assert.equal(basisLine({ videos: 6, posts: 3 }), "Based on your business, 6 videos you made and how your posts did.");
  assert.match(basisLine({ videos: 1, posts: 0 }), /^Based on your business and 1 video you made\./u);
});

test("an idea handed to the form keeps its length and platform", () => {
  assert.equal(ideaBrief({ idea: "Show the first loaf.", seconds: 30, platform: "tiktok" }), "Show the first loaf. About 30 seconds, for TikTok.");
  assert.equal(ideaBrief({ idea: "Show the first loaf." }), "Show the first loaf.");
  assert.equal(lengthLabel(60), "1 min");
  assert.equal(lengthLabel(90), "1.5 min");
  assert.equal(lengthLabel(undefined), null);
});

test("a locked week says how many videos are left", () => {
  assert.match(lockedLine({ videos: 1, unlock: 3 }), /^Make 2 more videos /);
  assert.match(lockedLine({ videos: 2, unlock: 3 }), /^Make 1 more video /);
});
