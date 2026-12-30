import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { test } from "node:test";

const source = readFileSync(new URL("./why.tsx", import.meta.url), "utf8");
const texts = [...source.matchAll(/<p className="bs-ps-text">([^]*?)<\/p>/gu)].map((match) => (match[1] ?? "").replace(/<[^>]+>/gu, "").replace(/\s+/gu, " ").trim());

test("the texts under the two solution pictures are the same length", () => {
  assert.equal(texts.length, 2);
  const [first = "", second = ""] = texts;
  assert.ok(Math.abs(first.length - second.length) <= 5, `${first.length} and ${second.length} letters`);
});

test("the walkthrough has a still picture and is small enough to load fast", () => {
  const clip = /src="(\/brand\/[^"]+\.mp4)"/u.exec(source)?.[1] ?? "";
  const file = (path: string): URL => new URL(`../../../../public${path}`, import.meta.url);
  assert.ok(existsSync(file(clip.replace(".mp4", ".jpg"))));
  assert.ok(statSync(file(clip)).size < 600 * 1024);
});
