import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { SEARCH_WAIT_MS, SLOW_SEARCH_MS } from "./search-timing.ts";

const processor = readFileSync(new URL("../../../../server/internal/discovery/processor.go", import.meta.url), "utf8");

function serverMaxAgeMs(): number {
  const match = /maxAge\s*=\s*(\d+)\s*\*\s*time\.(Minute|Second)/u.exec(processor);
  assert.ok(match, "maxAge not found in processor.go");
  return Number(match[1]) * (match[2] === "Minute" ? 60_000 : 1_000);
}

test("the page never gives up on a search the server is still running", () => {
  assert.ok(
    SEARCH_WAIT_MS > serverMaxAgeMs(),
    `the page waits ${SEARCH_WAIT_MS} ms but the server runs a search for up to ${serverMaxAgeMs()} ms`,
  );
});

test("a slow search says so before it finishes", () => {
  assert.ok(SLOW_SEARCH_MS < SEARCH_WAIT_MS);
});
