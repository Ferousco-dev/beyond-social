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

test("the hero video is kept by the browser, under a name that changes with the video", () => {
  const config = readFileSync(new URL("../../next.config.ts", import.meta.url), "utf8");
  const named = /HERO_VIDEO: string \| null = "(\/[^"]+)"/.exec(showcase);
  assert.ok(/-\d+\.mp4$/.test(named?.[1] ?? ""), "number the hero video file, so a new video gets a new name");
  assert.match(config, /source: "\/brand\/hero-tour-:version\(\\\\d\+\)\.:kind\(mp4\|jpg\)"/);
  assert.match(config, /max-age=31536000, immutable/);
});

function widthOf(mp4: Buffer): number {
  const track = mp4.indexOf("tkhd");
  const size = mp4.readUInt32BE(track - 4);
  return mp4.readUInt32BE(track - 4 + size - 8) / 65536;
}

test("the hero video is wide enough to look sharp on a large screen", () => {
  const named = /HERO_VIDEO: string \| null = "(\/[^"]+)"/.exec(showcase);
  const width = widthOf(readFileSync(new URL(`../../public${named?.[1]}`, import.meta.url)));
  assert.ok(width >= 1920, `the hero video is ${width} px wide and will look blurry; record it at 1920 or more`);
});
