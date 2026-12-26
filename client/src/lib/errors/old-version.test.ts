import assert from "node:assert/strict";
import { test } from "node:test";

import { reopenOnNewVersion } from "./old-version.ts";

const named = (name: string, message = ""): Error => Object.assign(new Error(message), { name });

function visit(): { open: (error: unknown, now: number) => boolean; reloads: () => number } {
  const kept = new Map<string, string>();
  let reloads = 0;
  const store = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
  return { open: (error, now) => reopenOnNewVersion(error, store, now, () => (reloads += 1)), reloads: () => reloads };
}

test("a page left open through an update opens again on the new version", () => {
  for (const error of [named("ChunkLoadError"), named("UnrecognizedActionError"), new Error("Loading CSS chunk 12 failed"), new Error("Failed to fetch dynamically imported module")]) {
    const page = visit();
    assert.equal(page.open(error, 1_000_000), true);
    assert.equal(page.reloads(), 1);
  }
});

test("it never loops, and a real error is shown as one", () => {
  const page = visit();
  page.open(named("ChunkLoadError"), 1_000_000);
  assert.equal(page.open(named("ChunkLoadError"), 1_010_000), false);
  assert.equal(page.open(named("TypeError", "x is undefined"), 2_000_000), false);
  assert.equal(page.reloads(), 1);
});
