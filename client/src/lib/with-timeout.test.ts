import assert from "node:assert/strict";
import { test } from "node:test";

import { TimedOut, withTimeout } from "./with-timeout.ts";

test("a call that never answers stops waiting at its limit", async () => {
  await assert.rejects(withTimeout(new Promise(() => undefined), 20), TimedOut);
});

test("a call that answers in time gives its answer", async () => {
  assert.equal(await withTimeout(Promise.resolve(7), 1000), 7);
});
