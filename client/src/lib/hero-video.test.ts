import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { test } from "node:test";

const showcase = readFileSync(new URL("../components/landing/home/showcase.tsx", import.meta.url), "utf8");
const FOUR_MB = 4 * 1024 * 1024;

test("the hero video is in the site and stays small enough to load fast", () => {
  const named = /HERO_VIDEO: string \| null = "(\/[^"]+\.mp4)"/.exec(showcase);
  assert.ok(named, "the hero has no video set");
  const size = statSync(new URL(`../../public${named[1]}`, import.meta.url)).size;
  assert.ok(size < FOUR_MB, `the hero video is ${Math.round(size / 1024)} KB; keep it under 4 MB`);
});
