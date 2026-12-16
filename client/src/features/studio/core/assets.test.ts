import assert from "node:assert/strict";
import { test } from "node:test";

import { addAsset, removeAsset } from "./ops.ts";
import { type Asset, type Project } from "./types.ts";
import { emptyProject } from "./validate.ts";

const file = (n: number): Asset => ({ src: `media/${n}`, name: `File ${n}`, kind: "video", duration: 4 });

function withFiles(count: number): Project {
  let project = emptyProject();
  for (let n = 0; n < count; n += 1) {
    const next = addAsset(project, file(n));
    assert.ok(next.ok);
    project = next.value;
  }
  return project;
}

test("a file can be taken off the list, and only that file", () => {
  const removed = removeAsset(withFiles(3), "media/1");
  assert.ok(removed.ok);
  assert.deepEqual(removed.value.assets?.map((a) => a.src), ["media/0", "media/2"]);
});

test("the 101st file is refused, so the upload must not be placed", () => {
  const full = withFiles(100);
  assert.equal(addAsset(full, file(100)).ok, false);
  const freed = removeAsset(full, "media/0");
  assert.ok(freed.ok);
  assert.equal(addAsset(freed.value, file(100)).ok, true, "removing one makes room again");
});
