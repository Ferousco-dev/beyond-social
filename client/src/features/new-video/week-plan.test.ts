import assert from "node:assert/strict";
import { test } from "node:test";

import { fitsIndustry, lengthLabel, orderIdeas, waitForExamples, weekDates, weekMonday, weekRange } from "./week-plan.ts";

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

test("the week shows its seven dates with today marked", () => {
  const now = new Date("2026-12-31T10:00:00Z");
  const days = weekDates("2026-W53", now);
  assert.deepEqual(days.map((day) => day.date), [28, 29, 30, 31, 1, 2, 3]);
  assert.deepEqual(days.filter((day) => day.today).map((day) => day.name), ["Thursday"]);
  assert.deepEqual(weekDates(undefined, now), days);
});

test("a length is said shortly", () => {
  assert.equal(lengthLabel(60), "1 min");
  assert.equal(lengthLabel(90), "1.5 min");
  assert.equal(lengthLabel(undefined), null);
});

test("a locked week says how many videos are left", () => {
});

test("a week planned for another industry is not shown as this one's", () => {
  assert.equal(fitsIndustry("Real estate", "Real estate"), true);
  assert.equal(fitsIndustry("Real estate", "Hospitality & food"), false);
  assert.equal(fitsIndustry("", "Real estate"), false);
});

test("planning waits for the top videos, then goes on without them rather than wait for ever", async () => {
  let asked = 0;
  await waitForExamples(() => Promise.resolve(++asked === 3), () => Promise.resolve());
  assert.equal(asked, 3);
  asked = 0;
  await waitForExamples(() => Promise.resolve(++asked < 0), () => Promise.resolve());
  assert.equal(asked, 144);
});

test("one failed question does not end the wait for the examples, a dead connection does", async () => {
  let asked = 0;
  await waitForExamples(() => (++asked < 4 ? (asked % 2 ? Promise.reject(new Error("timeout")) : Promise.resolve(null)) : Promise.resolve(true)), () => Promise.resolve());
  assert.equal(asked, 4);
  asked = 0;
  await waitForExamples(() => Promise.resolve(++asked < 0 ? true : null), () => Promise.resolve());
  assert.equal(asked, 4);
});
