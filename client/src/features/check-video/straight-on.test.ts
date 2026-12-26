import assert from "node:assert/strict";
import { test } from "node:test";

import { straightOn } from "./straight-on.ts";

test("nothing is asked between Make video and the script", () => {
  const plain: { idea: string; reference?: { url: string } | null } = { idea: "a home" };
  assert.equal(straightOn(plain).reference, null);
  assert.equal(straightOn({ ...plain, reference: null }).reference, null);
  assert.deepEqual(straightOn({ ...plain, reference: { url: "https://example.com/v" } }).reference, { url: "https://example.com/v" });
});
