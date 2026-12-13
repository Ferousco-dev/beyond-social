import assert from "node:assert/strict";
import test from "node:test";

import { buildRequestConfig, timeoutFor } from "./request-config.ts";

test("public Go API requests can be cached for static marketing pages", () => {
  const config = buildRequestConfig({ anonymous: true, method: "GET" });

  assert.equal(config.cache, "force-cache");
  assert.deepEqual(config.next, { revalidate: 300 });
});

test("authenticated Go API requests stay uncached", () => {
  const config = buildRequestConfig({ method: "GET" });

  assert.equal(config.cache, "no-store");
  assert.equal(config.next, undefined);
});

test("a page never waits long on a slow read, but a change still may", () => {
  assert.ok(timeoutFor({}) <= 10_000, `a read waits ${timeoutFor({})} ms`);
  assert.ok(timeoutFor({ method: "GET" }) <= 10_000);
  assert.ok(timeoutFor({ method: "POST" }) >= 30_000);
  assert.equal(timeoutFor({ method: "GET", timeoutMs: 60_000 }), 60_000);
});
