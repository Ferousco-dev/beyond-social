import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync(new URL("./home.css", import.meta.url), "utf8");

test("product screens keep their light colours when the page goes dark", () => {
  const block = /\/\* Product screens stay light \*\/\n([^{]+)\{([^}]+)\}/u.exec(css);
  assert.ok(block, "home.css pins light colours on the product screens");
  for (const screen of [".bs-toast", ".bs-crop", ".bs-desk-real", ".bs-iphone-screen"]) assert.ok(block[1]?.includes(screen), screen);
  for (const colour of ["--bs-ink:", "--bs-ink-mute:", "--bs-blue-50:"]) assert.ok(block[2]?.includes(colour), colour);
});

const phones = /@media \(max-width: 639px\) \{\n((?: {2}[^\n]*\n)*?)\}\n[^]*$/u.exec(css.slice(css.indexOf(".home-btn-pair,")))?.[1] ?? "";

test("on phones the two hero buttons share one row in equal halves", () => {
  assert.match(phones, /\.home-btn-row \{[^}]*grid-template-columns: 1fr 1fr/u);
  assert.match(phones, /\.home-btn-row > a \{[^}]*min-width: 0/u);
});

test("on phones a stacked pair of buttons is full width, so both are the same width", () => {
  assert.match(phones, /\.home-btn-pair \{[^}]*flex-direction: column[^}]*align-items: stretch[^}]*width: 100%/u);
});

test("a button in a pair never breaks its label onto two lines", () => {
  assert.match(css, /\.home-btn-pair > a,\n\.home-btn-row > a \{ white-space: nowrap; \}/u);
});

const landing = new URL("../", import.meta.url);
const screens = readdirSync(landing, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".tsx"));

test("every pair of landing buttons sits in a pair or a row", () => {
  let pairs = 0;
  for (const file of screens) {
    const source = readFileSync(new URL(file, landing), "utf8");
    const second = source.match(/"home-btn-glass[" ]/gu)?.length ?? 0;
    const holders = source.match(/"home-btn-(pair|row)[" ]/gu)?.length ?? 0;
    assert.equal(holders, second, `${file}: each second button needs a home-btn-pair or home-btn-row around it`);
    pairs += holders;
  }
  assert.ok(pairs >= 3, "the hero, the features call to action and the closing panel each hold a pair");
});

test("the strip of businesses loops without a gap and stands still for people who ask for less motion", () => {
  const strip = readFileSync(new URL("./audience-strip.tsx", import.meta.url), "utf8");
  assert.match(strip, /<Names \/>\s*<Names copy \/>/u);
  assert.match(css, /\.home-audience-list \{[^}]*gap: 10px; padding-right: 10px/u);
  assert.match(css, /prefers-reduced-motion: reduce\) \{\n {2}\.home-audience [^]*?\.home-audience-track \{[^}]*animation: none/u);
});
