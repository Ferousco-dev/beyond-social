import assert from "node:assert/strict";
import { test } from "node:test";

import { handoverBody } from "../studio/core/server-long-video.ts";
import { checkedLongParts, checkedScenes } from "./sent-scene.ts";

const FACE = "00000000-0000-4000-8000-000000000001";
const VOICE = "00000000-0000-4000-8000-000000000002";
const ROOM = "00000000-0000-4000-8000-000000000003";
const YARD = "00000000-0000-4000-8000-000000000004";

const values = {
  aspectRatio: "9:16" as const,
  firstFrameId: FACE,
  personMediaId: FACE,
  personVoiceMediaId: VOICE,
  continuity: "The same person",
  assetShots: [{ mediaId: ROOM }, { mediaId: YARD }],
};
const lines = [
  { seconds: 8, shows: " She walks\n in. ", says: "Come  and see this.", talk: true, mediaId: ROOM, inRoom: true },
  { seconds: 6, shows: "", says: "", talk: false, mediaId: YARD },
];

test("a line asks for its own shot, words and pictures", () => {
  const [room, yard] = checkedScenes(values, lines, false);
  assert.deepEqual(room, {
    look: "The same person",
    prompt: "She walks in.\nSays: Come and see this.",
    seconds: 8,
    aspectRatio: "9:16",
    sound: true,
    imageMediaId: ROOM,
    personMediaId: FACE,
    voiceMediaId: VOICE,
    onScreen: "person",
  });
  assert.equal(yard?.onScreen, "place");
  assert.equal(yard?.voiceMediaId, undefined);
  assert.equal(yard?.imageMediaId, YARD);
});

test("only a line where a person is seen moving follows the reference, and the server is handed the same piece", () => {
  const REFERENCE = "00000000-0000-4000-8000-000000000005";
  const following = { ...values, referenceMediaId: REFERENCE };
  const placed = lines.map((line, index) => ({ ...line, copyFrom: index * 4 + 1.5 }));
  const [person, place] = checkedScenes(following, placed, false);
  assert.equal(person?.referenceMediaId, REFERENCE);
  assert.equal(person?.referenceStart, 1.5);
  assert.equal(place?.referenceMediaId, undefined);
  assert.equal(checkedScenes(values, placed, false)[0]?.referenceMediaId, undefined);
  const parts = checkedLongParts(following, placed, String);
  const body = handoverBody("p", { jobId: "j", script: "x", state: "running", generator: "long", parts }, () => "new");
  assert.equal(body.parts[0]?.reference_media_id, REFERENCE);
  assert.equal(body.parts[0]?.reference_start, 1.5);
  assert.equal(body.parts[1]?.reference_media_id, undefined);
});

test("the clips the server starts later carry the same things the page showed", () => {
  const shown = checkedScenes(values, lines, false);
  const parts = checkedLongParts(values, lines, (index) => `key-${index}`);
  const body = handoverBody("p", { jobId: "j", script: "x", state: "running", generator: "long", aspectRatio: "9:16", sound: false, look: "The same person", parts }, () => "new");
  body.parts.forEach((part, index) => {
    const scene = shown[index];
    assert.ok(scene);
    assert.equal(part.says ? `${part.prompt}\nSays: ${part.says.split(/\s+/u).join(" ")}` : part.prompt, scene.prompt);
    assert.equal(part.seconds, scene.seconds);
    assert.equal(part.image_media_id, scene.imageMediaId);
    assert.equal(part.person_media_id, scene.personMediaId);
    assert.equal(part.person_voice_media_id, scene.voiceMediaId);
    assert.equal(part.on_screen, scene.onScreen);
    assert.deepEqual(part.place_media_ids, scene.placeMediaIds);
  });
  assert.equal(body.look, shown[0]?.look);
  assert.equal(body.aspect_ratio, shown[0]?.aspectRatio);
});

test("a line on the person's own photo is filmed in the nearest room, never from their photo alone", () => {
  const KITCHEN = "00000000-0000-4000-8000-000000000006";
  const home = { ...values, assetShots: [{ mediaId: ROOM, also: [KITCHEN] }, { mediaId: YARD }] };
  const own = { seconds: 5, shows: "Talking to the camera.", says: "Welcome in.", talk: true, mediaId: FACE };
  const room = { seconds: 6, shows: "", says: "", talk: false, mediaId: ROOM };
  const yard = { seconds: 6, shows: "", says: "", talk: false, mediaId: YARD };

  const [opening] = checkedScenes(home, [own, room, yard], false);
  assert.equal(opening?.onScreen, "person");
  assert.deepEqual(opening?.placeMediaIds, [ROOM, KITCHEN], "the room after it, with that room's other pictures");

  const closing = checkedScenes(home, [room, yard, own], false)[2];
  assert.deepEqual(closing?.placeMediaIds, [YARD], "with no line after it, the room before it");

  const [, shown] = checkedScenes(home, [own, room], false);
  assert.deepEqual(shown?.placeMediaIds, [KITCHEN], "a room's own line is unchanged");

  const parts = checkedLongParts(home, [own, room], String);
  const body = handoverBody("p", { jobId: "j", script: "x", state: "running", generator: "long", parts }, () => "new");
  assert.deepEqual(body.parts[0]?.place_media_ids, [ROOM, KITCHEN], "the server is handed the same room");

  const filmed = { ...values, assetShots: [{ mediaId: ROOM, footageSeconds: 9 }] };
  assert.equal(checkedScenes(filmed, [own, { ...room }], false)[0]?.placeMediaIds, undefined, "a video of a place is not a photo to follow");
});

test("a video filmed by someone else says so for every line the person is seen in, now and when the server starts the rest", () => {
  const friend = { ...values, camera: "friend" as const };
  const [person, place] = checkedScenes(friend, lines, false);
  assert.equal(person?.filmedBy, "other");
  assert.equal(place?.filmedBy, undefined);
  const parts = checkedLongParts(friend, lines, String);
  const body = handoverBody("p", { jobId: "j", script: "x", state: "running", generator: "long", parts }, () => "new");
  assert.equal(body.parts[0]?.filmed_by, "other");
  assert.equal(body.parts[1]?.filmed_by, undefined);
  assert.equal(checkedScenes({ ...values, camera: "" as const }, lines, false)[0]?.filmedBy, undefined);
});

test("the reference's own angle is what a clip is asked for, until they type one or pick who films", () => {
  const low = "Held at knee height, looking up at them.";
  const like = lines.map((line) => ({ ...line, likeCamera: low }));
  assert.deepEqual(checkedScenes(values, like, false).map((scene) => scene.camera), [low, low]);
  assert.deepEqual(checkedScenes({ ...values, camera: "friend" }, like, false).map((scene) => scene.camera), [undefined, low]);
  assert.equal(checkedScenes(values, [{ ...lines[0]!, likeCamera: low, camera: "From above." }], false)[0]?.camera, "From above.");
  const body = handoverBody("p", { jobId: "j", script: "x", state: "running", generator: "long", parts: checkedLongParts(values, like, String) }, () => "new");
  assert.equal(body.parts[1]?.camera, low);
});
