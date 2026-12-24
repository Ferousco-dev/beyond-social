import assert from "node:assert/strict";
import test from "node:test";

import { TOURS, onPage, pageRun, pageStart, parseProgress } from "./steps.ts";

const steps = TOURS["first-video"];

test("the first-video tour starts on Assets with the person's face and ends on the Generate button", () => {
  assert.equal(steps[0]?.page, "/dashboard/assets");
  assert.equal(steps[1]?.target, "assets-add");
  assert.equal(steps.at(-1)?.target, "video-generate");
});

test("a page run covers only that page's steps, from where the person is", () => {
  assert.deepEqual(pageRun(steps, 0, "/dashboard/assets"), [0, 1]);
  assert.deepEqual(pageRun(steps, 1, "/dashboard/assets"), [1, 1]);
  assert.deepEqual(pageRun(steps, 2, "/dashboard/videos/new"), [2, 5]);
});

test("a step waiting on another page shows nothing here", () => {
  assert.equal(pageRun(steps, 2, "/dashboard/assets"), null);
  assert.equal(pageRun(steps, 0, "/dashboard/projects"), null);
  assert.equal(pageRun(steps, steps.length, "/dashboard/assets"), null);
});

test("the editor tour matches any project page", () => {
  const first = TOURS.editor[0]!;
  assert.equal(onPage(first, "/editor/abc"), true);
  assert.equal(onPage(first, "/editor"), false);
});

test("saved progress is read defensively", () => {
  assert.equal(parseProgress(null), null);
  assert.equal(parseProgress("not json"), null);
  assert.deepEqual(parseProgress('{"step":3,"done":false}'), { step: 3, done: false });
  assert.deepEqual(parseProgress('{"step":-1,"done":true}'), { step: 0, done: true });
});

test("coming back mid-page starts that page's steps again", () => {
  assert.equal(pageStart(steps, 1), 0);
  assert.equal(pageStart(steps, 4), 2);
  assert.equal(pageStart(steps, 0), 0);
});
