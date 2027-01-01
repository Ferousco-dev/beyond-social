import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const features = join(import.meta.dirname, "..");
const code = (folder: string): string =>
  readdirSync(join(features, folder), { recursive: true, encoding: "utf8" })
    .filter((name) => /\.tsx?$/u.test(name) && !name.includes(".test."))
    .map((name) => readFileSync(join(features, folder, name), "utf8"))
    .join("\n");

test("a reference video is only there when it was added to this video", () => {
  const box = readFileSync(join(features, "new-video/components/video-box.tsx"), "utf8");
  assert.match(box, /const \{ reference, problem: referenceProblem, addLink, clear \} = useReference\(\);/u);
  assert.doesNotMatch(box, /assetReference|savedReference/u);
});

test("a reference video is never saved on an asset or shown with the assets", () => {
  for (const folder of ["new-video", "asset-library", "onboarding"]) assert.doesNotMatch(code(folder), /assets\/groups\/[^`]*\/reference|LibraryReference/u, folder);
  assert.doesNotMatch(code("asset-library"), /reference video|Add a reference/iu);
  assert.equal(existsSync(join(features, "asset-library/components/reference-tile.tsx")), false);
});
