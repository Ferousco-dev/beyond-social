import assert from "node:assert/strict";
import { test } from "node:test";

import { firstFrames } from "./stack.ts";

test("a crash report carries the top of the stack so it can be traced", () => {
  const stack = "Error: Rendered fewer hooks than expected.\n    at a (https://x/_next/static/chunks/1.js:1:2)\n    at b (https://x/2.js:3:4)";
  assert.equal(firstFrames(stack), " | at a (https://x/_next/static/chunks/1.js:1:2) | at b (https://x/2.js:3:4)");
  assert.equal(firstFrames(undefined), "");
});
