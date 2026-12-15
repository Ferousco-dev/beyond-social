import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const start = css.indexOf("@media (max-width: 639.98px)");
const phone = start === -1 ? "" : css.slice(start);

const px = (selector: string, property: string): number => {
  const block = new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}\\s*\\{([^}]*)\\}`, "u").exec(phone)?.[1] ?? "";
  return Number(new RegExp(`${property}:\\s*([\\d.]+)px`, "u").exec(block)?.[1] ?? 0);
};

test("phones have their own size scale in globals.css", () => {
  assert.notEqual(start, -1, "the phone size scale block is missing");
  assert.match(phone, /--text-2xl:/u, "page titles need a phone size");
});

test("fields are 16px on phones so the page never zooms in", () => {
  assert.equal(px('button[role="combobox"]', "font-size"), 16);
});

test("buttons are big enough for a thumb on phones", () => {
  assert.ok(px(".btn-md", "height") >= 40, ".btn-md must be at least 40px on phones");
  assert.ok(px(".btn-sm", "height") >= 36, ".btn-sm must be at least 36px on phones");
});
