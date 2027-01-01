import assert from "node:assert/strict";
import { test } from "node:test";

import { addText, textStart } from "./add-text.ts";
import { captionLook, captionMoment, DEFAULT_CAPTION_STYLE } from "./captions.ts";
import { keptInside } from "./keep-inside.ts";
import { sampleFor } from "./sample-caption.ts";
import { addItem, deleteItem, restyleCaptions } from "./ops.ts";
import { type Item, type Project, type Result } from "./types.ts";
import { emptyProject } from "./validate.ts";

function must(result: Result<Project>): Project {
  assert.ok(result.ok, result.ok ? "" : result.error);
  return result.value;
}

test("text can be added again and again at the same moment, each in its own place", () => {
  let project = emptyProject();
  for (const n of [1, 2, 3]) project = must(addText(project, `t${n}`, 1, 3, `text-${n}`));
  const texts = project.tracks.flatMap((track) => track.items).filter((item) => item.kind === "text");
  assert.equal(texts.length, 3);
  assert.equal(new Set(texts.map((item) => (item.kind === "text" ? item.style.y : 0))).size, 3);
});

test("text added with the playhead at the end is still seen", () => {
  const clip: Item = { kind: "video", id: "v", start: 0, duration: 10, src: "media:v", trimIn: 0, sourceDuration: 10, volume: 1 };
  const project = must(addItem(emptyProject(), "video", clip));
  assert.equal(textStart(project, 10, 3), 7);
  assert.equal(textStart(project, 4, 3), 4);
});

test("a look picked before there are captions is kept for them", () => {
  assert.deepEqual(captionLook(emptyProject()), DEFAULT_CAPTION_STYLE);
  const picked = must(restyleCaptions(emptyProject(), { preset: "box", color: "#00ff00" }));
  assert.equal(captionLook(picked).preset, "box");
  assert.equal(captionLook(picked).color, "#00ff00");
  assert.equal(sampleFor(picked)?.style.preset, "box");
});

test("changing the look goes to a moment where a caption is on screen", () => {
  const caption: Item = { kind: "caption", id: "c", start: 5, duration: 2, text: "Hi", style: DEFAULT_CAPTION_STYLE };
  const project = must(addItem(emptyProject(), "captions", caption));
  assert.equal(sampleFor(project), null);
  assert.equal(captionMoment(project, 6), 6);
  assert.equal(captionMoment(project, 0), 5.3);
  assert.equal(captionMoment(emptyProject(), 0), null);
});

test("new text never lands on words that are already there", () => {
  let project = emptyProject();
  const heights = (): number[] => project.tracks.flatMap((track) => track.items).flatMap((item) => (item.kind === "text" ? [item.style.y] : []));
  for (const n of [1, 2, 3]) project = must(addText(project, `t${n}`, 1, 3, `text-${n}`));
  project = must(deleteItem(project, "t1"));
  for (const n of [4, 5, 6, 7, 8, 9, 10]) project = must(addText(project, `t${n}`, 1, 3, `text-${n}`));
  const sorted = heights().sort((a, b) => a - b);
  assert.equal(sorted.length, 9);
  sorted.slice(1).forEach((y, i) => assert.ok(y - sorted[i]! > 0.03, sorted.join()));
});

test("only a look with coloured key words shows one in its sample", () => {
  for (const preset of ["classic", "minimal", "pill", "box", "karaoke"] as const) assert.equal(sampleFor(must(restyleCaptions(emptyProject(), { preset })))?.style.keywords, undefined, preset);
  assert.ok(sampleFor(must(restyleCaptions(emptyProject(), { preset: "pop" })))?.style.keywords);
});

test("long words are kept inside the video", () => {
  const frame = { width: 1000, height: 2000 };
  assert.deepEqual(keptInside({ x: 500, y: 100 }, { w: 900, h: 600 }, frame), { x: 500, y: 320 });
  assert.deepEqual(keptInside({ x: 990, y: 1990 }, { w: 200, h: 100 }, frame), { x: 890, y: 1930 });
  assert.deepEqual(keptInside({ x: 500, y: 1000 }, { w: 900, h: 100 }, frame), { x: 500, y: 1000 });
});

test("new text keeps clear of a tall caption", () => {
  const tall: Item = { kind: "caption", id: "c", start: 0, duration: 5, text: "Come and see this very bright living room that gets the sun all morning every day", style: { ...DEFAULT_CAPTION_STYLE, y: 0.15 } };
  const project = must(addText(must(addItem(emptyProject(), "captions", tall)), "t", 1, 3, "text-1"));
  const text = project.tracks.flatMap((track) => track.items).find((item) => item.id === "t");
  assert.ok(text?.kind === "text" && text.style.y > 0.35, JSON.stringify(text));
});
