import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

test("a reference video that has loaded can be used with one press", () => {
  const sheet = read("./reference-sheet.tsx");
  assert.match(sheet, /Use this video/u, "the sheet must offer to use the video it shows");
  assert.match(sheet, /onUse && \(reference\.src \|\| reference\.embed\)/u, "the button waits for the video to load");
});

test("New Video closes the sheet when the video is used", () => {
  assert.match(read("./video-box.tsx"), /<ReferenceSheet[^>]*onUse=\{\(\) => setSheet\(null\)\}/su);
});

test("the way to take the reference out is always in view, since an idea can bring one by itself", () => {
  assert.match(read("./picked-strip.tsx"), /aria-label="Remove the reference video" className=\{cn\(REMOVE, "[^"]*(?<!:)\bopacity-100"/u);
});
