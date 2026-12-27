import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";

import { CAPTION_ANIMATIONS, CAPTION_FONTS, ENTRANCE_SECONDS, entranceAt, fontString, typedWords } from "./caption-look.ts";
import { projectSchema } from "./types.ts";

test("every caption font has its file in the app, so no caption falls back to a system font", () => {
  for (const font of CAPTION_FONTS) {
    assert.ok(existsSync(`public/fonts/captions/${font.file}.woff2`), `${font.label} has no file`);
  }
  assert.equal(new Set(CAPTION_FONTS.map((f) => f.family)).size, CAPTION_FONTS.length);
});

test("a caption with no font, or a font this version does not know, is drawn in the default one", () => {
  assert.equal(fontString(undefined, 40), fontString("rounded", 40));
  assert.equal(fontString("gone", 40), fontString("rounded", 40));
  assert.match(fontString("tall", 64), /^400 64px 'Caption Tall'/);
});

test("every animation ends at rest, so a paused frame after the arrival shows the plain caption", () => {
  for (const animation of CAPTION_ANIMATIONS) {
    const done = entranceAt(animation, 10);
    assert.deepEqual({ scale: done.scale, alpha: done.alpha, drop: done.drop }, { scale: 1, alpha: 1, drop: 0 }, animation);
  }
});

test("each animation arrives in its own way", () => {
  const early = ENTRANCE_SECONDS / 4;
  assert.ok(entranceAt("pop", early).scale < 1);
  assert.ok(entranceAt("fade", early).alpha < 0.5 && entranceAt("fade", early).scale === 1);
  assert.ok(entranceAt("slide", early).drop > 0);
  assert.ok(entranceAt("bounce", ENTRANCE_SECONDS * 0.8).scale > 1, "a bounce runs past its size before it settles");
  assert.deepEqual(entranceAt("none", 0), { scale: 1, alpha: 1, drop: 0, letters: null });
  assert.equal(entranceAt(undefined, early).scale, entranceAt("pop", early).scale);
});

test("a typed caption writes one letter after another and never shows an empty frame", () => {
  assert.equal(entranceAt("type", 0).letters, 1);
  assert.deepEqual(typedWords(["HUGE", "car", "porch"], 1), ["H"]);
  assert.deepEqual(typedWords(["HUGE", "car", "porch"], 6), ["HUGE", "ca"]);
  assert.deepEqual(typedWords(["HUGE", "car", "porch"], 99), ["HUGE", "car", "porch"]);
  assert.deepEqual(typedWords(["HUGE", "car"], null), ["HUGE", "car"]);
});

const project = (style: Record<string, unknown>) => ({
  version: 1,
  width: 1080,
  height: 1920,
  fps: 30,
  tracks: [{ id: "t1", kind: "caption", items: [{ id: "c1", kind: "caption", start: 0, duration: 2, text: "HUGE car porch", style: { color: "#ffffff", size: 96, y: 0.6, ...style } }] }],
});

test("a project keeps its caption font, key word font, outline and animation when saved and opened", () => {
  const saved = projectSchema.safeParse(project({ font: "tall", keyFont: "script", keyScale: 1.6, keyCaps: true, uppercase: false, animation: "bounce", outline: "#000000" }));
  assert.ok(saved.success, saved.success ? "" : JSON.stringify(saved.error.issues));
  const opened = projectSchema.safeParse(project({}));
  assert.ok(opened.success, "a project saved before fonts existed still opens");
});

test("a font or animation the editor does not have is refused, never drawn as something else by surprise", () => {
  assert.equal(projectSchema.safeParse(project({ font: "wingdings" })).success, false);
  assert.equal(projectSchema.safeParse(project({ animation: "explode" })).success, false);
  assert.equal(projectSchema.safeParse(project({ keyScale: 9 })).success, false);
  assert.equal(projectSchema.safeParse(project({ outline: "red" })).success, false);
});
