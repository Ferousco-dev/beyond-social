import assert from "node:assert/strict";
import { test } from "node:test";

import { chosenSeries, episodeNote, episodePlan, pickSeries, seriesLabel, seriesName } from "./series-view.ts";
import type { Series } from "./types.ts";

const bakery: Series = { id: "92000000-0000-4000-8000-000000000001", name: "Bakery days", look: "Ada in her bakery", aspect_ratio: "9:16", episodes: 3 };
const form = { seriesId: "", seriesName: "", continuity: "Ada in her bakery", aspectRatio: "9:16", objective: "The oven breaks", idea: "", title: "" };

test("a series chip names the episode that would be made next", () => {
  assert.equal(seriesLabel(bakery), "Bakery days · Ep 4");
  assert.equal(seriesLabel({ ...bakery, episodes: 0 }), "Bakery days · Ep 1");
});

test("picking a series takes its cast's look and shape word for word", () => {
  assert.deepEqual(pickSeries(bakery), { seriesId: bakery.id, seriesName: "", continuity: "Ada in her bakery", aspectRatio: "9:16" });
  assert.equal(pickSeries({ ...bakery, aspect_ratio: "4:3" }).aspectRatio, undefined);
  assert.equal(chosenSeries([bakery], bakery.id), bakery);
  assert.equal(chosenSeries([bakery], ""), null);
  assert.equal(chosenSeries([], bakery.id), null);
});

test("an episode's note is one short line about the video", () => {
  assert.equal(episodeNote({ objective: "  The oven\n breaks ", idea: "x", title: "y" }), "The oven breaks");
  assert.equal(episodeNote({ objective: "", idea: "", title: "Cake" }), "Cake");
  const long = episodeNote({ objective: "word ".repeat(200), idea: "", title: "" });
  assert.ok(long.length <= 400 && !long.endsWith(" "));
});

test("a started video becomes the next episode, the first of a new series, or nothing", () => {
  assert.deepEqual(episodePlan({ ...form, seriesId: bakery.id }), { kind: "next", seriesId: bakery.id, note: "The oven breaks" });
  assert.deepEqual(episodePlan({ ...form, seriesName: "  Bakery   days " }), { kind: "first", name: "Bakery days", look: "Ada in her bakery", aspectRatio: "9:16", note: "The oven breaks" });
  assert.deepEqual(episodePlan(form), { kind: "none" });
  assert.deepEqual(episodePlan({ ...form, seriesName: "Bakery days", continuity: " " }), { kind: "none" });
  assert.deepEqual(episodePlan({ ...form, seriesId: bakery.id, objective: "" }), { kind: "none" });
  assert.equal(seriesName("n".repeat(80)).length, 60);
});
