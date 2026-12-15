import assert from "node:assert/strict";
import { test } from "node:test";

import { jobSettled } from "./job-state.ts";

test("a status check that could not be read does not end a paid job", () => {
  assert.equal(jobSettled("error"), false);
  assert.equal(jobSettled("working"), false);
  assert.equal(jobSettled("done"), true);
  assert.equal(jobSettled("failed"), true);
});
