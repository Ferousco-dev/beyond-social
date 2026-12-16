import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { HOOK_KINDS, hookKindOf } from "./hook-kinds.ts";

test("the form offers exactly the hook kinds the server knows", () => {
  const go = readFileSync(new URL("../../../../server/internal/autofill/autofill.go", import.meta.url), "utf8");
  const list = go.slice(go.indexOf("var HookKinds"), go.indexOf("func hookRule"));
  const server = [...list.matchAll(/\{"([a-z-]+)",/gu)].map((match) => match[1]);
  const client = HOOK_KINDS.map((kind) => kind.value).filter(Boolean);
  assert.ok(server.length > 0, "the server list was found");
  assert.deepEqual(client, server);
});

test("an unknown saved hook kind falls back to the AI's pick", () => {
  assert.equal(hookKindOf("question"), "question");
  assert.equal(hookKindOf("clickbait"), "");
  assert.equal(hookKindOf(undefined), "");
});
