import assert from "node:assert/strict";
import { test } from "node:test";

import { commit, createHistory, undo } from "./history.ts";
import { addAsset } from "./ops.ts";
import { hasPending, pendingId, swapInHistory } from "./pending-media.ts";
import { type Project } from "./types.ts";
import { emptyProject } from "./validate.ts";

const stand = `media:${pendingId("a1")}`;

function withUpload(): Project {
  const added = addAsset(emptyProject(), { src: stand, name: "clip.mp4", kind: "video", duration: 4 });
  assert.ok(added.ok);
  return added.value;
}

test("a file still uploading holds the save until its real reference arrives", () => {
  const project = withUpload();
  assert.equal(hasPending(project), true);
  const history = swapInHistory(commit(createHistory(emptyProject()), project), stand, "media:real-id");
  assert.equal(hasPending(history.present), false);
  assert.deepEqual(history.present.assets?.map((a) => a.src), ["media:real-id"]);
});

test("a failed upload is taken out of every undo step", () => {
  const history = swapInHistory(commit(createHistory(emptyProject()), withUpload()), stand, null);
  assert.equal(hasPending(history.present), false);
  assert.equal(history.present.assets?.length ?? 0, 0);
  assert.equal(hasPending(undo(history).present), false);
});
