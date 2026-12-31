import assert from "node:assert/strict";
import { test } from "node:test";

import { checkedLongParts, checkedScenes } from "../generate-form/sent-scene.ts";
import { handoverBody } from "../studio/core/server-long-video.ts";
import { swapPicture, type CheckLine } from "./lines.ts";
import { filmedAnew, keepWays, onEveryLine, PERSON_ANGLES, personAngles, withFitted, withWay } from "./ways.ts";

const FACE = "00000000-0000-4000-8000-000000000001";
const ROOM = "00000000-0000-4000-8000-000000000003";
const YARD = "00000000-0000-4000-8000-000000000004";
const person: CheckLine = { mediaId: ROOM, inRoom: true, seconds: 5, shows: "She waves.", says: "Come in.", talk: true };
const place: CheckLine = { mediaId: YARD, seconds: 5, shows: "The yard.", says: "And the yard.", talk: false };
const values = { aspectRatio: "9:16" as const, firstFrameId: FACE, personMediaId: FACE, personVoiceMediaId: "", continuity: "", camera: "selfie" as const, assetShots: [{ mediaId: ROOM }, { mediaId: YARD }] };
const seen = (line: CheckLine): boolean => line.inRoom === true;

test("a camera typed on a line is what the page shows and what the server is handed", () => {
  const lines = [{ ...person, camera: " Low angle. ", manner: "Calm." }, { ...place, camera: "From above.", manner: "Calm." }];
  const [first, second] = checkedScenes(values, lines, false);
  assert.deepEqual([first?.camera, first?.manner], ["Low angle.", "Calm."]);
  assert.deepEqual([second?.camera, second?.manner], ["From above.", undefined]);
  const body = handoverBody("p", { jobId: "j", script: "x", state: "running", generator: "long", parts: checkedLongParts(values, lines, String) }, () => "new");
  assert.deepEqual([body.parts[0]?.camera, body.parts[0]?.manner, body.parts[1]?.camera], ["Low angle.", "Calm.", "From above."]);
});

test("an emptied box goes back to ours", () => {
  assert.deepEqual(withWay({ ...person, camera: "Low." }, { camera: " " }), person);
});

test("a rewrite, shorter or not, keeps the camera", () => {
  const before = [{ ...person, camera: "Low." }, place];
  assert.equal(keepWays([person, place], before)[0]?.camera, "Low.");
  assert.equal(keepWays([place, { ...person, seconds: 3 }, person], before)[1]?.camera, "Low.");
});

test("a new picture of the same kind keeps the camera, and the person taking a place's spot does not", () => {
  const camera = "From above.";
  assert.equal(swapPicture([{ ...place, camera }], 0, { mediaId: ROOM, name: "Room" })[0]?.camera, camera);
  assert.equal(swapPicture([{ ...place, camera }], 0, { mediaId: FACE, name: "Ada", person: true })[0]?.camera, undefined);
});

test("one camera goes on every line of its kind, and picking who films keeps it unless they cannot film it", () => {
  const lines = onEveryLine([{ ...person, camera: "Low." }, place, person], 0, seen);
  assert.deepEqual(lines.map((line) => line.camera), ["Low.", undefined, "Low."]);
  assert.deepEqual(filmedAnew(lines, true).map((line) => line.camera), lines.map((line) => line.camera), "typed words stay");
  const far = PERSON_ANGLES.find((angle) => angle.far)?.camera;
  assert.equal(filmedAnew([{ ...person, camera: far }], true)[0]?.camera, undefined, "a selfie cannot be three metres away");
  assert.equal(filmedAnew([{ ...person, camera: far }], false)[0]?.camera, far);
  assert.equal(personAngles(true).some((angle) => angle.far), false);
});

test("like the video films a line the way the reference is filmed, and a pick of who films wins", () => {
  const line = { ...person, filmedLike: "reference" as const };
  assert.equal(checkedScenes({ ...values, camera: "" }, [line], false)[0]?.filmedBy, "reference");
  assert.equal(checkedScenes(values, [line], false)[0]?.filmedBy, "self");
});

test("an angle picked while the rest of the script is being fitted is kept", () => {
  const fitted = withFitted([{ ...person, camera: "Low angle." }], [{ ...person, says: "Come on in." }], [person]);
  assert.deepEqual([fitted[0]?.camera, fitted[0]?.says], ["Low angle.", "Come on in."]);
});

test("words typed on another line while the first edit is fitted are never lost", () => {
  const sent = [{ ...person, says: "Edited." }, place];
  const now = [{ ...person, says: "Edited." }, { ...place, says: "Typed while it ran.", mediaId: ROOM }];
  const fitted = withFitted(now, [{ ...person, says: "Edited." }, { ...place, says: "Fitted.", shows: "The yard, slowly." }], sent);
  assert.deepEqual([fitted[1]?.says, fitted[1]?.shows, fitted[1]?.mediaId], ["Typed while it ran.", "The yard, slowly.", ROOM]);
});
