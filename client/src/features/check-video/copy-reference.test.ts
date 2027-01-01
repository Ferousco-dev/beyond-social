import assert from "node:assert/strict";
import { test } from "node:test";

import { onScreenOf } from "../generate-form/review-plan.ts";
import { linesFrom, swapPicture } from "./lines.ts";
import { angleFor, filmedLike, inRooms, lengthOf, onCamera, orderedLike, piecesOf, shapeOf, startWithin, vibeOf, filmedLikeOf } from "./copy-reference.ts";

const copied = { mediaId: "ref", seconds: 40, scenes: [{ start: 0, end: 9, moves: "Walks in", presenter: "Points left" }, { start: 9, end: 31, moves: "Slow pan", presenter: "Points left" }, { start: 31, end: 40, moves: "Pulls back", presenter: "Points left" }] };

test("each line copies the scene at the same point in the reference, from where that scene starts", () => {
  assert.deepEqual(piecesOf(copied, [5, 10, 5]), [{ from: 0, moves: "Walks in", presenter: "Points left", filmIt: "" }, { from: 9, moves: "Slow pan", presenter: "Points left", filmIt: "" }, { from: 31, moves: "Pulls back", presenter: "Points left", filmIt: "" }]);
});

test("a piece never runs past the end of the reference, and a short one starts at its beginning", () => {
  assert.equal(piecesOf({ ...copied, scenes: [] }, [10, 10, 15])[2]?.from, 22.9);
  assert.equal(piecesOf({ seconds: 6, scenes: [] }, [8, 8])[1]?.from, 0);
});

test("a video whose length was not read is as long as its last scene, and no piece is shown past the end", () => {
  assert.equal(lengthOf(0, copied.scenes), 40);
  assert.equal(lengthOf(12, copied.scenes), 12);
  assert.equal(startWithin(16, 7, 10), 3);
  assert.equal(startWithin(16, 7, 5), 0);
});

test("changing a line's photo keeps the piece of the reference it copies", () => {
  const lines = linesFrom([{ mediaId: "kitchen", seconds: 5, copyFrom: 9 }], [{ shows: "Slow pan", says: "Hi", talk: false }]);
  assert.equal(swapPicture(lines, 0, { mediaId: "bedroom", name: "Bedroom" })[0]?.copyFrom, 9);
});

test("the script writer is told how the reference films each line, and what the person does only when they are in it", () => {
  const piece = { from: 9, moves: "Wide, slow pan left", presenter: "Points at the window" };
  assert.equal(filmedLike("Kitchen", piece, false), "Kitchen. The reference moves like this, so go the same way but small and slow, from where this photo was taken: Wide, slow pan left.");
  assert.match(filmedLike("Ada", piece, true), /The camera moves like this: Wide, slow pan left\./u);
  assert.match(filmedLike("Ada", piece, true), /The person moves like this: Points at the window\./u);
  assert.equal(filmedLike("Kitchen", undefined, false), "Kitchen");
});

const slot = (mediaId: string) => ({ mediaId, seconds: 5 });
const order = (scenes: readonly (readonly [number, number, string])[], slots: readonly string[]) =>
  orderedLike(slots.map(slot), { seconds: 20, scenes: scenes.map(([start, end, presenter]) => ({ start, end, moves: "", presenter })) }, "me").map((item) => item.mediaId);

test("the video opens the way the reference does, not on the person's face", () => {
  assert.deepEqual(order([[0, 10, ""], [10, 15, "Points at the window"], [15, 20, ""]], ["me", "hall", "kitchen", "bedroom"]), ["hall", "kitchen", "me", "bedroom"]);
  assert.deepEqual(order([[0, 5, "Waves"], [5, 20, ""]], ["me", "hall", "kitchen", "bedroom"]), ["me", "hall", "kitchen", "bedroom"]);
});

test("a reference with nobody on camera keeps the person for the end, and every picked photo stays in", () => {
  assert.deepEqual(order([[0, 20, ""]], ["me", "hall", "kitchen", "bedroom"]), ["hall", "kitchen", "bedroom", "me"]);
  assert.deepEqual(order([[0, 20, "Talks"]], ["me", "hall", "kitchen", "me"]), ["me", "me", "hall", "kitchen"]);
  assert.deepEqual(order([], ["me", "hall"]), ["me", "hall"]);
});

test("a scene Gemini says shows nobody is not taken for one with a person", () => {
  assert.equal(onCamera("None. Nobody is on camera"), "");
  assert.equal(onCamera(" Points left "), "Points left");
});

test("the person is filmed inside the room the reference shows someone in, and only there", () => {
  const copied = { seconds: 15, scenes: [{ start: 0, end: 5, moves: "", presenter: "" }, { start: 5, end: 15, moves: "", presenter: "Walks to the window" }] };
  const rooms = inRooms(["hall", "kitchen", "bedroom"].map(slot), copied);
  assert.deepEqual(rooms?.map((room) => [room.mediaId, room.inRoom ?? false]), [["hall", false], ["kitchen", true], ["bedroom", true]]);
  const lines = linesFrom(rooms ?? [], [{ shows: "a", says: "", talk: false }, { shows: "b", says: "Hi", talk: true }]);
  assert.deepEqual(lines.map((line) => onScreenOf(line, "me")), ["place", "person", "person"]);
  const moved = swapPicture(lines, 1, { mediaId: "study", name: "Study" })[1];
  assert.deepEqual([moved?.inRoom, moved?.talk], [true, true]);
  assert.equal(swapPicture(lines, 1, { mediaId: "me", name: "Me", person: true })[1]?.inRoom, undefined);
});

test("a reference that shows nobody puts nobody in the rooms", () => {
  assert.equal(inRooms([slot("hall")], { seconds: 5, scenes: [{ start: 0, end: 5, moves: "", presenter: "" }] }), null);
});

test("the script writer hears how the person in the reference talks", () => {
  const watched = { hook: "", style: "", pacing: "", presenterStyle: "Warm and quick", scenes: [{ visual: "Lounge", says: "What I like here is the width." }, { visual: "Balcony", says: "" }] };
  const shape = shapeOf(watched);
  assert.match(shape, /Warm and quick/u);
  assert.match(shape, /"What I like here is the width\."/u);
  assert.match(shape, /never copy its sentences/u);
  assert.doesNotMatch(shapeOf({ ...watched, scenes: [{ visual: "Lounge", says: "" }] }), /What is heard|How the person talks/u);
});

test("a long reference never crowds out the idea: whole lines only, up to a limit", () => {
  const line = "word ".repeat(40).trim();
  const shape = shapeOf({ hook: "", style: "", pacing: "", presenterStyle: "", scenes: Array.from({ length: 30 }, () => ({ visual: "", says: line })) });
  assert.equal(shape.split(`"${line}"`).length - 1, 5);
});

test("whoever directs the video is told how the reference feels", () => {
  assert.equal(vibeOf({ mood: "Warm", pacing: "Brisk.", cameraStyle: "", presenterStyle: "Big hand gestures" }), "Vibe to match, from the reference video. Mood: Warm. Pace: Brisk. The person: Big hand gestures.");
  assert.equal(vibeOf({ mood: "", pacing: "", cameraStyle: "", presenterStyle: "" }), "");
});

test("a reference filmed by someone else is never taken for a selfie, even one watched before this was asked", () => {
  const scene = { shot: "full body", camera: "walking backwards ahead of her", presenter: "walks in, both hands moving" };
  assert.equal(filmedLikeOf({ filmedBy: "other", cameraStyle: "handheld", scenes: [scene] }), "reference");
  assert.equal(filmedLikeOf({ filmedBy: "", cameraStyle: "handheld", scenes: [scene] }), "reference");
  assert.equal(filmedLikeOf({ filmedBy: "", cameraStyle: "handheld", scenes: [{ ...scene, shot: "close selfie" }] }), "self");
  assert.equal(filmedLikeOf({ filmedBy: "self", cameraStyle: "", scenes: [scene] }), "self");
  assert.equal(filmedLikeOf({ filmedBy: "", cameraStyle: "", scenes: [{ ...scene, presenter: "" }] }), undefined);
});

test("a line is filmed from the angle the reference uses there, and never with one meant for a person on a place alone", () => {
  const low = "From one metre away, held at knee height and looking up at them, walking backwards slowly.";
  const [walks, room] = piecesOf({ seconds: 10, scenes: [{ start: 0, end: 5, moves: "", presenter: "Walks in", filmIt: low }, { start: 5, end: 10, moves: "", presenter: "", filmIt: "Held high in the corner, looking down, still." }] }, [5, 5]);
  assert.equal(angleFor(walks, true), low);
  assert.equal(angleFor(walks, false), "");
  assert.match(angleFor(room, false), /looking down/u);
  assert.equal(angleFor(undefined, true), "");
});
