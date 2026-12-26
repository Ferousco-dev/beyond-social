import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { attemptFor, type Attempt } from "../generate-form/attempt.ts";
import { ATTEMPT_KEY, keep, kept } from "./kept-start.ts";

function tab(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
  const held = new Map<string, string>();
  return { getItem: (key) => held.get(key) ?? null, setItem: (key, value) => void held.set(key, value), removeItem: (key) => void held.delete(key) };
}

test("a reload while a video is starting is the same purchase, not a second one", () => {
  const store = tab();
  const video = { idea: "Tour of the flat", seconds: 12 };
  const first = attemptFor(null, video, () => "key-1");
  keep(ATTEMPT_KEY, first, store);
  const afterReload = attemptFor(kept<Attempt>(ATTEMPT_KEY, store), video, () => "key-2");
  assert.equal(afterReload.key, "key-1");
});

test("a changed video, or one that clearly did not start, is a new purchase", () => {
  const store = tab();
  keep(ATTEMPT_KEY, attemptFor(null, { seconds: 12 }, () => "key-1"), store);
  assert.equal(attemptFor(kept<Attempt>(ATTEMPT_KEY, store), { seconds: 20 }, () => "key-2").key, "key-2");
  keep(ATTEMPT_KEY, null, store);
  assert.equal(kept(ATTEMPT_KEY, store), null);
});

test("the start keeps its key and its paid video before it asks the server", () => {
  const hook = readFileSync(new URL("./use-start-video.ts", import.meta.url), "utf8");
  assert.ok(hook.indexOf("keep(ATTEMPT_KEY, attempt.current)") < hook.indexOf("await startGeneration("), "the key must be kept before the request leaves");
  assert.match(hook, /keep\(UNSAVED_KEY, generation\)/u);
  assert.match(hook, /kept<ProjectGeneration>\(UNSAVED_KEY\)/u);
});
