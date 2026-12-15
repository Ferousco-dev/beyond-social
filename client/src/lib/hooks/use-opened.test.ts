import assert from "node:assert/strict";
import { test } from "node:test";

import { withOpened } from "./use-opened.ts";

test("a tab once opened stays open when another is shown", () => {
  const first = withOpened(new Set(["chat"]), "editor");
  assert.deepEqual([...first], ["chat", "editor"]);
  assert.equal(withOpened(first, "chat"), first);
});
