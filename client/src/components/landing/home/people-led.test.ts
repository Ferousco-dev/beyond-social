import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

const read = (file: string): string => readFileSync(new URL(file, import.meta.url), "utf8");
const steps = read("./step-screens.tsx");
const features = read("./features.tsx");

const credits = readFileSync(new URL("../../../../public/images/landing/CREDITS.md", import.meta.url), "utf8");
const frames = read("./frames.tsx");

test("every photo in the steps and the feature cards is a credited stock photo, never one of our users", () => {
  for (const source of [steps, features]) {
    const used = [...source.matchAll(/PHOTO\.(\w+)/gu)].map((match) => match[1] ?? "");
    assert.ok(used.length > 0);
    for (const name of used) {
      const file = new RegExp(`\\b${name}: .*/([\\w-]+\\.jpg)`, "u").exec(frames)?.[1] ?? "no file";
      assert.ok(credits.includes(`| ${file} |`), `${name} has no photographer in CREDITS.md`);
    }
    assert.doesNotMatch(source, /\b(?:skin|serum|vitamin)/iu);
  }
});

test("the screens they use are in the site", () => {
  for (const [, file] of frames.matchAll(/\/(home-[a-z]+\.jpg)/gu)) {
    assert.ok(existsSync(new URL(`../../../../public/images/landing/${file}`, import.meta.url)), file);
  }
});

test("results are promised for YouTube only, the one platform that shares its numbers", () => {
  assert.match(features, /For YouTube, see the views/u);
  assert.doesNotMatch(steps, /views in the first day/u);
});
