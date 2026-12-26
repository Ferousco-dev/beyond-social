import assert from "node:assert/strict";
import { test } from "node:test";

import { fitWords, roomsFor, tourNote, tourOf, tourParts } from "./tour.ts";

const FACE = "11111111-1111-4111-8111-111111111111";
const HOME = "22222222-2222-4222-8222-222222222222";
const PRODUCT = "33333333-3333-4333-8333-333333333333";

test("a photo of the person and their own place video make one video, the person over the place", () => {
  const tour = tourOf([{ mediaId: FACE, person: true }, { mediaId: HOME, footageSeconds: 42 }]);
  assert.ok(tour);
  assert.equal(tour.faceMediaId, FACE);
  assert.equal(tour.seconds, 42);
  const parts = tourParts(tour);
  const base = parts.filter((part) => !part.over);
  const over = parts.filter((part) => part.over);
  assert.equal(base.reduce((sum, part) => sum + part.seconds, 0), 42, "the whole home video plays, untouched");
  assert.ok(base.every((part) => part.mediaId === HOME && part.footage));
  assert.equal(over.reduce((sum, part) => sum + part.seconds, 0), 42, "the person is there for the whole time");
  assert.deepEqual(over.map((part) => part.overAt), [0, 14, 28]);
  assert.ok(over.every((part) => part.seconds >= 3 && part.seconds <= 15 && part.mediaId === FACE));
});

test("the person never gets a clip of their own next to the place video", () => {
  const tour = tourOf([{ mediaId: FACE, person: true }, { mediaId: HOME, footageSeconds: 20 }]);
  assert.ok(tour);
  assert.equal(tourParts(tour).some((part) => !part.over && !part.footage), false);
});

test("without a person, or without a place video, nothing changes", () => {
  assert.equal(tourOf([{ mediaId: HOME, footageSeconds: 42 }]), null);
  assert.equal(tourOf([{ mediaId: FACE, person: true }, { mediaId: PRODUCT }]), null);
  assert.equal(tourOf([{ mediaId: PRODUCT }, { mediaId: HOME, footageSeconds: 42 }]), null, "a product picture is not a person");
  assert.equal(tourOf([{ mediaId: FACE, person: true }, { mediaId: HOME, footageSeconds: 2 }]), null, "footage too short to play");
});

test("several place videos play one after another, the person over all of them", () => {
  const tour = tourOf([{ mediaId: FACE, person: true }, { mediaId: HOME, footageSeconds: 10 }, { mediaId: PRODUCT, footageSeconds: 8 }]);
  assert.ok(tour);
  assert.equal(tour.seconds, 18);
  assert.deepEqual(tourParts(tour).filter((part) => part.over).map((part) => [part.overAt, part.seconds]), [[0, 10], [10, 8]]);
});

test("the form says plainly how the person and the place are combined, and what is left out", () => {
  const tour = tourOf([{ mediaId: FACE, person: true }, { mediaId: PRODUCT }, { mediaId: HOME, footageSeconds: 42 }]);
  assert.ok(tour);
  const notes = tourNote(tour, { person: "Ada", unused: ["Blue kettle"] });
  assert.match(notes[0] ?? "", /Ada talks in a round bubble over your own video for all 42 seconds/);
  assert.match(notes[1] ?? "", /"Blue kettle" is not used/);
  assert.ok(notes.every((note) => !note.includes("\u2014")));
});

test("each stretch of the tour is told what the home video shows in it", () => {
  const scenes = [
    { start: 0, end: 9, visual: "Front door and hallway" },
    { start: 9, end: 20, visual: "Kitchen with an island" },
    { start: 20, end: 30, visual: "Main bedroom" },
  ];
  assert.deepEqual(roomsFor(scenes, [{ overAt: 0, seconds: 15 }, { overAt: 15, seconds: 15 }]), ["Front door and hallway. Kitchen with an island", "Kitchen with an island. Main bedroom"]);
  assert.deepEqual(roomsFor([], [{ overAt: 0, seconds: 15 }]), [""]);
});

test("words that cannot be said in the time never stop in the middle of a thought", () => {
  assert.equal(fitWords("Short line.", 10), "Short line.");
  assert.equal(fitWords("Welcome inside Sunny Apartment! First up, this lounge gets incredible light from the tall windows.", 7), "Welcome inside Sunny Apartment!");
  assert.equal(fitWords("I usually prefer city lofts, but this place is making a strong case today.", 5), "I usually prefer city lofts.");
  assert.equal(fitWords("And right over here you get a full kitchen with great counter space.", 5), "");
});

test("a tour is said to camera, so its words are paced at two a second", () => {
  const text = Array.from({ length: 40 }, (_, i) => `w${i}.`).join(" ");
  assert.equal(fitWords(text, 15).split(" ").length, 30);
});
