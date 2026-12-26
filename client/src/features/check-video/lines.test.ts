import assert from "node:assert/strict";
import { test } from "node:test";

import { eachPicture, evenLines, linesFrom, removeLine, reslot, slotsOf, swapPicture, tooLong, totalSeconds, typedEdit } from "./lines.ts";

const shots = [{ mediaId: "face", person: true }, { mediaId: "living" }, { mediaId: "kitchen" }];
const words = (shows: string, says: string) => ({ shows, says, talk: true });
const lines = linesFrom(slotsOf(18, shots), [words("Ada", "Come in."), words("The living room", "Sit here."), words("The kitchen", "Cook here.")]);

test("each line keeps the picture its words were written for", () => {
  assert.deepEqual(lines.map((line) => [line.mediaId, line.says]), [["face", "Come in."], ["living", "Sit here."], ["kitchen", "Cook here."]]);
  assert.equal(totalSeconds(lines), 18);
});

test("a swapped picture is not told to show the old room", () => {
  const next = swapPicture(lines, 1, { mediaId: "bedroom", name: "Bedroom" });
  assert.equal(next[1]?.mediaId, "bedroom");
  assert.equal(next[1]?.says, "Sit here.");
  assert.match(next[1]?.shows ?? "", /Bedroom/u);
  assert.doesNotMatch(next[1]?.shows ?? "", /living/iu);
  assert.equal(next[2], lines[2]);
});

test("a line moved to the person's photo is them talking, and moved to a room is their voice over it", () => {
  const talking = swapPicture(lines, 1, { mediaId: "face", name: "Ada", person: true })[1];
  assert.deepEqual([talking?.talk, talking?.shows], [true, "Talking to the camera."]);
  assert.equal(swapPicture(lines, 0, { mediaId: "kitchen", name: "Kitchen" })[0]?.talk, false);
});

test("taking a line out shortens the video, and the last line stays", () => {
  const two = removeLine(lines, 1);
  assert.equal(totalSeconds(two), 12);
  assert.equal(removeLine(removeLine(two, 0), 0).length, 1);
});

test("words that cannot be said in time are caught", () => {
  assert.equal(tooLong({ says: "word ".repeat(10), seconds: 5, talk: true }), null);
  assert.equal(tooLong({ says: "word ".repeat(13), seconds: 5, talk: true }), 12);
});

test("a person's own videos play whole, whatever length was asked for", () => {
  const slots = slotsOf(15, [{ mediaId: "face", person: true }, { mediaId: "walk", footageSeconds: 24 }]);
  assert.equal(totalSeconds(slots), 24);
  assert.ok(slots.every((slot) => slot.mediaId === "walk"));
  assert.equal(slots[1]?.trimIn, 12);
});

test("a new length keeps the pictures and their order", () => {
  const slots = reslot(lines, 60);
  assert.equal(totalSeconds(slots), 60);
  assert.deepEqual([...new Set(slots.map((slot) => slot.mediaId))], ["face", "living", "kitchen"]);
});

test("with no plan the script is shared out so every line can be said", () => {
  const even = evenLines(slotsOf(18, shots), "One two three. Four five six. Seven eight nine.", ["Ada", "Living room", "Kitchen"]);
  assert.ok(even.every((line) => line.says !== "" && tooLong(line) === null));
});

test("three photos named living room are three lines, not one", () => {
  const all = eachPicture([{ mediaId: "face", person: true }, { mediaId: "living", also: ["living-2", "living-3"] }]);
  assert.deepEqual(slotsOf(24, all).map((slot) => slot.mediaId), ["face", "living", "living-2", "living-3"]);
});

test("only a real change to a line counts as an edit, and it says what changed", () => {
  const line = lines[1];
  assert.ok(line);
  assert.equal(typedEdit(line, { ...line, says: ` ${line.says} ` }, 1), null);
  assert.deepEqual(typedEdit(line, { ...line, says: "Look up." }, 1), { line: 2, edited: "words" });
  assert.deepEqual(typedEdit(line, { ...line, shows: "She sits." }, 1), { line: 2, edited: "shot" });
  assert.deepEqual(typedEdit(line, { ...line, says: "Look up.", shows: "She sits." }, 1), { line: 2, edited: "both" });
});
