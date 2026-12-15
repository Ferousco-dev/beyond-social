import assert from "node:assert/strict";
import { test } from "node:test";

import { personChoices, sceneLook, videoPersonImage } from "./scene-person.ts";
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
