import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { givenName, groupsOf, needsAccount, needsSetupFirst, propertyProblem, videoNeeds } from "./setup.ts";

const source = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

test("an account waits only for a name and a phone, never a face or a property", () => {
  assert.equal(needsAccount(["name", "face"]), true);
  assert.equal(needsAccount(["phone"]), true);
  assert.equal(needsAccount(["face", "voice", "photos", "about"]), false);
  assert.doesNotMatch(source("./components/setup-flow.tsx"), /StepYou|StepProperty/u);
});

test("a video asks for the person, then the property, and only for what is missing", () => {
  const file = { id: "1", label: "a", url: "" };
  const nothing = { face: null, voice: null, photos: [], videos: [] };
  assert.deepEqual(videoNeeds(nothing, false), ["you", "property"]);
  assert.deepEqual(videoNeeds(nothing, true), ["you"]);
  assert.deepEqual(videoNeeds({ ...nothing, face: file, voice: file }, false), ["property"]);
  assert.deepEqual(videoNeeds({ ...nothing, face: file, voice: file, photos: [file] }, false), []);
  assert.match(source("../new-video/components/video-box.tsx"), /<VideoSetup /u);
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
  assert.match(source("../../app/editor/layout.tsx"), /if \(!user\.setupDone\) redirect\("\/onboarding"\)/u);
  assert.match(source("../../app/dashboard/layout.tsx"), /if \(!user\.setupDone && !user\.isAdmin\) redirect\("\/onboarding"\)/u);
  assert.match(source("../../lib/supabase/middleware.ts"), /PROTECTED_PREFIXES = \[[^\]]*"\/onboarding"/u);
});

test("an admin sets up first too, and only the admin pages open before it", () => {
  for (const path of ["/dashboard", "/dashboard/videos/new", "/dashboard/assets", "/dashboard/administrator"]) assert.equal(needsSetupFirst(path), true, path);
  for (const path of ["/dashboard/admin", "/dashboard/admin/users"]) assert.equal(needsSetupFirst(path), false, path);
  assert.match(source("../../app/dashboard/layout.tsx"), /user\.setupDone \? null : <SetupGate \/>/u);
  assert.doesNotMatch(source("../../app/onboarding/page.tsx"), /isAdmin\) redirect/u);
});

test("Generate asks for the emailed code before it talks about credits, which only arrive after it", () => {
  const review = source("../generate-form/step-review.tsx");
  const asks = review.indexOf("askForEmailCode()");
  assert.ok(asks > 0 && asks < review.indexOf("setShortOpen(true)"));
  assert.match(review, /needsEmailCode\(started\.code\)/u, "a refusal from the server must open the code box too");
});
