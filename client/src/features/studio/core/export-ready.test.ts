import assert from "node:assert/strict";
import { test } from "node:test";

import { exportBlocker } from "./export-ready.ts";
import { addItem } from "./ops.ts";
import { type Item, type LongPart, type Project } from "./types.ts";
import { emptyProject } from "./validate.ts";

const clip: Item = { kind: "video", id: "a", start: 0, duration: 10, src: "media/a", trimIn: 0, sourceDuration: 10, volume: 1 };
const part = (state: LongPart["state"]): LongPart => ({ key: crypto.randomUUID(), prompt: "a walk", seconds: 10, state });

function withParts(states: LongPart["state"][], running = true): Project {
  const result = addItem(emptyProject(), "video", clip);
  assert.ok(result.ok);
  return { ...result.value, generation: { jobId: crypto.randomUUID(), script: "", state: running ? "running" : "completed", generator: "long", parts: states.map(part) } };
}

test("an empty video cannot be exported", () => {
  assert.match(exportBlocker(emptyProject()) ?? "", /Add something/);
});

test("a long video cannot be exported while a part is still being made", () => {
  assert.match(exportBlocker(withParts(["completed", "running", "pending"])) ?? "", /still being made/);
  assert.equal(exportBlocker(withParts(["completed", "completed"], false)), null);
  assert.equal(exportBlocker(withParts(["completed", "failed"])), null, "a failed part is not waited for");
});
