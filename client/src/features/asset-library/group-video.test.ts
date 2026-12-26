import assert from "node:assert/strict";
import { test } from "node:test";

import { groupChoices, groupNeeds, groupVideoStart, MAX_GROUP_PLACES, startsVideo } from "./group-video.ts";

const asset = (id: string, kind: "face" | "voice" | "environment" | "product", file_kind: string, consented = true, label = id) => ({
  id,
  kind,
  label,
  file_kind,
  consent_at: consented ? "2026-12-24T00:00:00Z" : null,
});

test("a group asks for a face first, then a place, then nothing", () => {
  assert.equal(groupNeeds([]), "face");
  assert.equal(groupNeeds([asset("room", "environment", "image")]), "face");
  assert.equal(groupNeeds([asset("ada", "face", "image")]), "environment");
  assert.equal(groupNeeds([asset("ada", "face", "image"), asset("room", "environment", "video")]), null);
});

test("a face nobody consented to, or a face that is a video, does not count", () => {
  assert.equal(groupNeeds([asset("ada", "face", "image", false), asset("room", "environment", "image")]), "face");
  assert.equal(groupNeeds([asset("ada", "face", "video"), asset("room", "environment", "image")]), "face");
});

test("a group's video starts from its face, its voice and every place in order", () => {
  const items = [
    asset("kitchen", "environment", "image", true, "Kitchen, new counters"),
    asset("ada", "face", "image"),
    asset("ada-voice", "voice", "audio"),
    asset("tour", "environment", "video", true, "Walk from the door"),
    asset("soap", "product", "image"),
  ];
  const made = groupVideoStart("Ada", items, "  A tour of my new listing  ");
  assert.deepEqual(made?.start, { face: "ada", voice: "ada-voice", places: ["kitchen", "tour"], name: "Ada" });
  assert.equal(made?.idea, "A tour of my new listing\n\nShow each of these places in this order, with the person explaining it: 1. Kitchen, new counters; 2. Walk from the door.");
});

test("a voice nobody consented to is left out and the video still starts", () => {
  const made = groupVideoStart("Ada", [asset("ada", "face", "image"), asset("v", "voice", "audio", false), asset("room", "environment", "image")], "A tour");
  assert.equal(made?.start.voice, undefined);
});

test("nothing starts without a wish, a face or a place", () => {
  const ready = [asset("ada", "face", "image"), asset("room", "environment", "image")];
  assert.equal(groupVideoStart("Ada", ready, "   "), null);
  assert.equal(groupVideoStart("Ada", [asset("ada", "face", "image")], "A tour"), null);
  assert.equal(groupVideoStart("Ada", [asset("room", "environment", "image")], "A tour"), null);
});

test("a video holds no more places than it has shots for", () => {
  const rooms = Array.from({ length: MAX_GROUP_PLACES + 4 }, (_, index) => asset(`room-${index}`, "environment", "image"));
  const made = groupVideoStart("Ada", [asset("ada", "face", "image"), ...rooms], "A tour");
  assert.equal(made?.start.places.length, MAX_GROUP_PLACES);
});

test("two pictures of one room are named to the planner once, and both still go into the video", () => {
  const items = [
    asset("ada", "face", "image"),
    asset("k1", "environment", "image", true, "Kitchen, from the door"),
    asset("k2", "environment", "image", true, "Kitchen 2"),
    asset("bed", "environment", "image", true, "Bedroom"),
  ];
  const made = groupVideoStart("Ada", items, "A tour");
  assert.deepEqual(made?.start.places, ["k1", "k2", "bed"]);
  assert.match(made?.idea ?? "", /1\. Kitchen, from the door; 2\. Bedroom\.$/u);
});

test("a person may leave out voices and places, never the face, and only what is left goes in", () => {
  const all = [
    asset("ada", "face", "image"),
    asset("say", "voice", "audio"),
    asset("unsigned", "voice", "audio", false),
    asset("kitchen", "environment", "image"),
    asset("garden", "environment", "video"),
    asset("soap", "product", "image"),
  ];
  assert.deepEqual(
    groupChoices(all).map((item) => item.id),
    ["say", "kitchen", "garden"],
  );
  const kept = all.filter((item) => item.id !== "say" && item.id !== "garden");
  const made = groupVideoStart("Home", kept, "A tour");
  assert.deepEqual(made?.start, { face: "ada", places: ["kitchen"], name: "Home" });
});

test("photos alone can start a video, with or without a person saved beside them", () => {
  assert.equal(startsVideo([asset("room", "environment", "image")]), true);
  assert.equal(startsVideo([asset("me", "face", "image"), asset("room", "environment", "video")]), true);
  assert.equal(startsVideo([asset("me", "face", "image"), asset("say", "voice", "audio")]), false);
  assert.equal(startsVideo([]), false);
});
