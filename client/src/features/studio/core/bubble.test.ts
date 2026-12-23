import assert from "node:assert/strict";
import { test } from "node:test";

import { bubbleCircle, bubbleOf, coverRect, DEFAULT_BUBBLE, setBubbles, touchesBubble, withBubble } from "./bubble.ts";
import { addItem } from "./ops.ts";
import { type Item, projectSchema } from "./types.ts";
import { emptyProject } from "./validate.ts";

const agent: Item = { kind: "video", id: "agent", start: 0, duration: 10, src: "media:agent", trimIn: 0, sourceDuration: 10, volume: 1 };

test("the overlay track holds a video, so a person can sit over the main video", () => {
  const placed = addItem(emptyProject(), "overlay", { ...agent, bubble: DEFAULT_BUBBLE });
  assert.ok(placed.ok);
  assert.ok(projectSchema.safeParse(placed.value).success);
  const tour: Item = { ...agent, id: "tour", src: "media:tour" };
  const both = addItem(placed.value, "video", tour);
  assert.ok(both.ok, "the main video plays under it for the same seconds");
});

test("the overlay track still refuses sound and text", () => {
  const sound: Item = { kind: "audio", id: "a", start: 0, duration: 5, src: "media:a", trimIn: 0, sourceDuration: 5, volume: 1 };
  assert.equal(addItem(emptyProject(), "overlay", sound).ok, false);
});

test("a video on the overlay track is always a bubble, and one on the video track fills the frame", () => {
  assert.deepEqual(bubbleOf({ kind: "overlay" }, agent), DEFAULT_BUBBLE);
  assert.equal(bubbleOf({ kind: "video" }, agent), undefined);
  const own = { x: 0.2, y: 0.8, size: 0.3 };
  assert.deepEqual(bubbleOf({ kind: "overlay" }, { ...agent, bubble: own }), own);
});

test("the bubble is round in any shape of video, sized by the frame's width", () => {
  assert.deepEqual(bubbleCircle({ x: 0.5, y: 0.5, size: 0.4 }, 1080, 1920), { cx: 540, cy: 960, radius: 216 });
  assert.deepEqual(bubbleCircle({ x: 0.5, y: 0.5, size: 0.4 }, 1920, 1080), { cx: 960, cy: 540, radius: 384 });
});

test("the clip fills the whole circle, keeping the top where the face is", () => {
  const circle = { cx: 500, cy: 500, radius: 100 };
  const tall = coverRect(720, 1280, circle);
  assert.equal(tall.w, 200);
  assert.ok(tall.h > 200);
  assert.ok(tall.y <= 400 && tall.y + tall.h >= 600, "no empty band above or below");
  assert.ok(400 - tall.y < tall.y + tall.h - 600, "more is cut from the bottom than the top");
  const wide = coverRect(1280, 720, circle);
  assert.equal(wide.h, 200);
  assert.ok(wide.x <= 400 && wide.x + wide.w >= 600);
});

test("a press grabs the bubble only inside its circle", () => {
  const bubble = { x: 0.5, y: 0.5, size: 0.4 };
  assert.equal(touchesBubble(bubble, { x: 0.5, y: 0.55 }, 1080, 1920), true);
  assert.equal(touchesBubble(bubble, { x: 0.5, y: 0.7 }, 1080, 1920), false);
});

test("a bubble can be moved, resized and hidden, within limits", () => {
  assert.deepEqual(withBubble(DEFAULT_BUBBLE, { x: 2, size: 5 }), { x: 0.98, y: DEFAULT_BUBBLE.y, size: 0.9 });
  assert.deepEqual(withBubble(DEFAULT_BUBBLE, { size: 0 }).size, 0.12);
  assert.equal(withBubble(DEFAULT_BUBBLE, { hidden: true }).hidden, true);
  assert.equal("hidden" in withBubble({ ...DEFAULT_BUBBLE, hidden: true }, { hidden: false }), false);
});

test("moving the presenter moves them for the whole video, not just the clip that was grabbed", () => {
  const first = addItem(emptyProject(), "overlay", { ...agent, bubble: DEFAULT_BUBBLE });
  assert.ok(first.ok);
  const second = addItem(first.value, "overlay", { ...agent, id: "agent2", start: 15, src: "media:agent2", bubble: DEFAULT_BUBBLE });
  assert.ok(second.ok);
  const moved = setBubbles(second.value, "agent", { x: 0.25, y: 0.8, size: 0.3 });
  assert.ok(moved.ok);
  const bubbles = moved.value.tracks.find((t) => t.kind === "overlay")?.items.map((i) => (i.kind === "video" ? i.bubble : undefined));
  assert.deepEqual(bubbles, [{ x: 0.25, y: 0.8, size: 0.3 }, { x: 0.25, y: 0.8, size: 0.3 }]);
  assert.equal(setBubbles(second.value, "missing", DEFAULT_BUBBLE).ok, false);
});
