import assert from "node:assert/strict";
import { test } from "node:test";

import { emptyProject } from "../core/validate.ts";
import { useStudio } from "./editor-store.ts";

test("an edit that changes nothing leaves the video saved, with no step to undo", () => {
  useStudio.getState().load("p", "Tour", 3, emptyProject());
  const before = useStudio.getState();
  assert.equal(before.edit((project) => ({ ok: true, value: project })), null);
  assert.equal(useStudio.getState().saveStatus, before.saveStatus);
  assert.equal(useStudio.getState().history, before.history);
  before.edit((project) => ({ ok: true, value: { ...project, fps: 24 } }));
  assert.equal(useStudio.getState().saveStatus, "pending");
});
