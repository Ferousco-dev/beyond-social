import assert from "node:assert/strict";
import test from "node:test";

import { ExportError, exportFailureMessage } from "./export-error.ts";

test("an export shows our own plain message as it is", () => {
  assert.equal(exportFailureMessage(new ExportError("A clip has no picture to export.")), "A clip has no picture to export.");
});

test("a browser's or library's own error text is never shown", () => {
  const raw = new DOMException("Failed to execute 'encode' on 'VideoEncoder': Cannot call 'encode' on a closed codec.", "InvalidStateError");
  assert.doesNotMatch(exportFailureMessage(raw), /VideoEncoder|codec/u);
  assert.doesNotMatch(exportFailureMessage(new Error("undefined is not an object")), /undefined/u);
});
