import assert from "node:assert/strict";
import { test } from "node:test";

import { partBehind, personChoices, pictureChoices, remakeLook, remakePerson, sceneLook, videoPersonImage } from "./scene-person.ts";
import { type Project } from "./types.ts";
import { emptyProject } from "./validate.ts";

const OWN = "11111111-1111-4111-8111-111111111111";
const SAVED = "22222222-2222-4222-8222-222222222222";
const PART = "33333333-3333-4333-8333-333333333333";
const JOB = "44444444-4444-4444-8444-444444444444";

function made(
  generation: Partial<NonNullable<Project["generation"]>>,
): Project {
  return {
    ...emptyProject(),
    generation: { jobId: JOB, script: "", state: "completed", ...generation },
  };
}

test("a new scene starts from the same person as the video", () => {
  const project = made({
    imageMediaId: OWN,
    look: "a woman in a red coat, at a cafe",
    aspectRatio: "9:16",
  });
  const choices = personChoices(
    project,
    [{ mediaId: SAVED, label: "Ada" }],
    [],
  );
  assert.equal(choices[0]?.mediaId, OWN);
  assert.deepEqual(sceneLook(project, OWN), {
    imageMediaId: OWN,
    look: "a woman in a red coat, at a cafe",
    aspectRatio: "9:16",
  });
});

test("a long video's person comes from its parts when the video has no one picture", () => {
  const project = made({
    generator: "long",
    parts: [
      {
        key: JOB,
        prompt: "x",
        seconds: 5,
        state: "completed",
        imageMediaId: PART,
      },
    ],
  });
  assert.equal(videoPersonImage(project), PART);
});

test("picking someone else drops the old person's description", () => {
  const project = made({ imageMediaId: OWN, look: "a woman in a red coat" });
  assert.deepEqual(sceneLook(project, SAVED), { imageMediaId: SAVED });
});

test("a video made without a picture still keeps its person's description", () => {
  const project = made({
    look: "a man with a beard, in a garage",
    aspectRatio: "16:9",
  });
  assert.deepEqual(sceneLook(project, ""), {
    look: "a man with a beard, in a garage",
    aspectRatio: "16:9",
  });
});

test("each person is offered once", () => {
  const project = made({ imageMediaId: OWN });
  const choices = personChoices(
    project,
    [
      { mediaId: OWN, label: "Me" },
      { mediaId: SAVED, label: "Ada" },
    ],
    [{ mediaId: SAVED, label: "ada.png" }],
  );
  assert.deepEqual(
    choices.map((c) => c.mediaId),
    [OWN, SAVED],
  );
});

test("a blank project offers only saved people", () => {
  assert.deepEqual(
    personChoices(emptyProject(), [{ mediaId: SAVED, label: "Ada" }], []),
    [{ mediaId: SAVED, label: "Ada" }],
  );
  assert.deepEqual(sceneLook(emptyProject(), ""), {});
});

test("a scene set in a picture keeps the person and is not told the video's old place", () => {
  const project = { generation: { imageMediaId: "ada", look: "Ada in a bright kitchen", aspectRatio: "9:16" } } as unknown as Parameters<typeof sceneLook>[0];
  assert.deepEqual(sceneLook(project, "ada", "bedroom"), { imageMediaId: "bedroom", personMediaId: "ada", aspectRatio: "9:16" });
  assert.deepEqual(sceneLook(project, "", "bedroom"), { imageMediaId: "bedroom", aspectRatio: "9:16" });
  assert.deepEqual(sceneLook(project, "ada", ""), { imageMediaId: "ada", look: "Ada in a bright kitchen", aspectRatio: "9:16" });
  assert.deepEqual(sceneLook(project, "ada", "ada"), { imageMediaId: "ada", look: "Ada in a bright kitchen", aspectRatio: "9:16" });
});

test("pictures to set a scene in are saved places first, then this project's, each once", () => {
  const a = { mediaId: "a", label: "Kitchen" };
  assert.deepEqual(pictureChoices([a, { mediaId: "", label: "x" }], [{ mediaId: "a", label: "again" }, { mediaId: "b", label: "Upload" }]), [a, { mediaId: "b", label: "Upload" }]);
});

const face = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const voice = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const room = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const room2 = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const file = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const other = "ffffffff-ffff-4fff-8fff-ffffffffffff";

const tourProject = {
  ...emptyProject({
    jobId: "99999999-9999-4999-8999-999999999999",
    script: "x",
    state: "done",
    generator: "long",
    aspectRatio: "9:16",
    parts: [{ key: "11111111-1111-4111-8111-111111111111", prompt: "p", seconds: 8, state: "done", mediaId: file, imageMediaId: room, personMediaId: face, personVoiceMediaId: voice, placeMediaIds: [room, room2] }],
  } as never),
};
const withClip = { ...tourProject, tracks: tourProject.tracks.map((track) => (track.id === "video" ? { ...track, items: [{ kind: "video" as const, id: "clip", start: 0, duration: 8, src: `media:${file}`, trimIn: 0, sourceDuration: 8, volume: 1 }] } : track)) };

test("a clip made again starts on its own person, and is sent the same face, voice and rooms", () => {
  assert.equal(remakePerson(withClip, "clip"), face);
  assert.deepEqual(remakeLook(withClip, "clip", face), { imageMediaId: room, personMediaId: face, voiceMediaId: voice, placeMediaIds: [room, room2], aspectRatio: "9:16" });
});

test("picking someone else, or another picture, never sends the first person's voice or rooms", () => {
  const someoneElse = remakeLook(withClip, "clip", other);
  assert.equal(someoneElse.voiceMediaId, undefined);
  assert.equal(someoneElse.placeMediaIds, undefined);
  assert.equal(someoneElse.imageMediaId, other);
  const elsewhere = remakeLook(withClip, "clip", face, other);
  assert.equal(elsewhere.voiceMediaId, undefined);
  assert.equal(elsewhere.imageMediaId, other);
  assert.equal(elsewhere.personMediaId, face);
});

test("a clip that was not made as a part of this video falls back to the video's person", () => {
  assert.equal(partBehind(withClip, "missing"), undefined);
  assert.deepEqual(remakeLook(withClip, undefined, ""), sceneLook(withClip, ""));
});
