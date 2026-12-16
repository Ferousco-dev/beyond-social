import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const studio = join(import.meta.dirname, "..");

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/u.test(entry.name) && !entry.name.includes(".test.") ? [path] : [];
  });
}

test("notices raised in the editor, like scene ready, have a place to show", () => {
  const raising = sources(studio).filter((path) => /\bnotify\(/u.test(readFileSync(path, "utf8")));
  assert.ok(raising.length > 0, "the scene ready notice is gone");
  const screen = readFileSync(join(studio, "components", "studio-screen.tsx"), "utf8");
  assert.match(screen, /<UndoToaster \/>/u, `${raising.join(", ")} raise notices, but the editor shows none`);
});
