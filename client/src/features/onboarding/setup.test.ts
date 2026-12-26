import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { givenName, groupsOf, propertyProblem, screenFor } from "./setup.ts";

const source = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

test("coming back opens the first screen with something missing", () => {
  assert.equal(screenFor({ done: false, missing: ["name", "phone", "face", "photos", "about"] }), "you");
  assert.equal(screenFor({ done: false, missing: ["face"] }), "you");
  assert.equal(screenFor({ done: false, missing: ["voice"] }), "you");
  assert.equal(screenFor({ done: false, missing: ["photos", "about"] }), "property");
  assert.equal(screenFor({ done: true, missing: [] }), "ready");
});

test("a property needs a name, three photos and a line for buyers", () => {
  assert.equal(propertyProblem({ name: " ", photos: 3, about: "x" })?.field, "name");
  assert.equal(propertyProblem({ name: "YX", photos: 1, about: "x" })?.message, "Add 2 more photos.");
  assert.equal(propertyProblem({ name: "YX", photos: 2, about: "x" })?.message, "Add 1 more photo.");
  assert.equal(propertyProblem({ name: "YX", photos: 3, about: " " })?.field, "about");
  assert.equal(propertyProblem({ name: "YX", photos: 3, about: "Near the MRT" }), null);
});

test("every photo and video needs a name the person gave it", () => {
  assert.equal(propertyProblem({ name: "YX", photos: 3, unnamed: "photo", about: "x" })?.message, "Name each photo.");
  assert.equal(propertyProblem({ name: "YX", photos: 3, unnamed: "video", about: "x" })?.field, "video");
  assert.equal(givenName("Photo 12"), "");
  assert.equal(givenName("Video"), "");
  assert.equal(givenName("Master bedroom"), "Master bedroom");
});

test("photos are sent in groups and none is dropped", () => {
  assert.deepEqual(groupsOf([1, 2, 3, 4, 5], 4), [[1, 2, 3, 4], [5]]);
});

test("the dashboard and the editor both send someone with unfinished setup back to it", () => {
  for (const layout of ["../../app/dashboard/layout.tsx", "../../app/editor/layout.tsx"]) {
    assert.match(source(layout), /if \(!user\.setupDone\) redirect\("\/onboarding"\)/u, layout);
  }
  assert.match(source("../../lib/supabase/middleware.ts"), /PROTECTED_PREFIXES = \[[^\]]*"\/onboarding"/u);
});

test("Generate asks for the emailed code before it talks about credits, which only arrive after it", () => {
  const review = source("../generate-form/step-review.tsx");
  const asks = review.indexOf("askForEmailCode()");
  assert.ok(asks > 0 && asks < review.indexOf("setShortOpen(true)"));
  assert.match(review, /needsEmailCode\(started\.code\)/u, "a refusal from the server must open the code box too");
});
