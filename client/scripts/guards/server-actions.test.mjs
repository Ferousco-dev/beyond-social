import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const SRC = new URL("../../src/", import.meta.url).pathname;

function sources(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/u.test(entry.name) ? [path] : [];
  });
}

/** Lines that export something other than an async function or a type. */
export function valueExports(text) {
  return text
    .split("\n")
    .filter((line) => /^export\s/u.test(line))
    .filter((line) => !/^export\s+(default\s+)?async\s+function\b/u.test(line))
    .filter((line) => !/^export\s+(type|interface)\b/u.test(line));
}

test("the check sees a list exported beside the actions, the mistake that broke every admin save", () => {
  const bad = '"use server";\nexport const VIDEO_ENGINES = ["a"] as const;\nexport async function save() {}\nexport type T = string;\nexport interface I {}\n';
  assert.deepEqual(valueExports(bad), ['export const VIDEO_ENGINES = ["a"] as const;']);
});

test("a server actions file exports only async functions and types, or none of its actions run", () => {
  const broken = sources(SRC)
    .map((path) => ({ path, text: readFileSync(path, "utf8") }))
    .filter(({ text }) => /^\s*["']use server["'];?/u.test(text))
    .flatMap(({ path, text }) => valueExports(text).map((line) => `${path.slice(SRC.length)}: ${line}`));
  assert.deepEqual(broken, []);
});
