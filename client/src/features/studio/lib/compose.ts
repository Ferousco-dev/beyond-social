import { animatedAt, entranceAt } from "../core/animate.ts";
import { bubbleCircle, bubbleOf, coverRect, type Bubble } from "../core/bubble.ts";
import { endOf } from "../core/find.ts";
import { madeByAI } from "../core/grain.ts";
import { type Item, type Project } from "../core/types.ts";
import { drawCaption, type Box } from "./draw-caption";
import { drawGrain } from "./draw-grain";

/**
 * Draws one frame of a project. The preview and the export both call this, so
 * what is shown is what gets rendered.
 */
export interface VideoFrame {
  readonly source: CanvasImageSource;
  readonly width: number;
  readonly height: number;
}

export interface FrameSources {
  video: (itemId: string) => VideoFrame | undefined;
  image: (src: string) => HTMLImageElement | undefined;
}

const isActive = (item: Item, time: number): boolean => time >= item.start && time < endOf(item);
const ease = (p: number): number => 1 - (1 - p) ** 3;

/**
 * Applies an item's entrance and opacity to the canvas and runs `draw` inside
 * it. Slide, zoom and wipe move or reveal the whole frame; fade and zoom also
 * fade the item in.
 */
function withMotion(ctx: CanvasRenderingContext2D, item: Item, time: number, draw: (opacity: number) => void): void {
  const { width, height } = ctx.canvas;
  const local = time - item.start;
  const enter = entranceAt(item, local);
  const p = enter ? ease(enter.progress) : 1;
  ctx.save();
  let opacity = animatedAt(item, local).opacity;
  if (enter?.type === "fade") opacity *= p;
  if (enter?.type === "slide") ctx.translate((1 - p) * width, 0);
  if (enter?.type === "zoom") {
    const s = 1.4 - 0.4 * p;
    ctx.translate(width / 2, height / 2);
    ctx.scale(s, s);
    ctx.translate(-width / 2, -height / 2);
    opacity *= p;
  }
  if (enter?.type === "wipe") {
    ctx.beginPath();
    ctx.rect(0, 0, width * p, height);
    ctx.clip();
  }
  ctx.globalAlpha = opacity;
  draw(opacity);
  ctx.restore();
}

function drawContained(ctx: CanvasRenderingContext2D, frame: VideoFrame): void {
  const { width, height } = ctx.canvas;
  if (frame.width === 0 || frame.height === 0) return;
  const scale = Math.min(width / frame.width, height / frame.height);
  const w = frame.width * scale;
  const h = frame.height * scale;
  ctx.drawImage(frame.source, (width - w) / 2, (height - h) / 2, w, h);
}

/** Draws a video inside its circle, with a thin white edge so it reads against any footage. */
function drawBubble(ctx: CanvasRenderingContext2D, frame: VideoFrame, bubble: Bubble): void {
  const { width, height } = ctx.canvas;
  if (frame.width === 0 || frame.height === 0) return;
  const circle = bubbleCircle(bubble, width, height);
  const box = coverRect(frame.width, frame.height, circle);
  ctx.save();
  ctx.beginPath();
  ctx.arc(circle.cx, circle.cy, circle.radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(frame.source, box.x, box.y, box.w, box.h);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(circle.cx, circle.cy, circle.radius, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(2, circle.radius * 0.04);
  ctx.strokeStyle = "#fff";
  ctx.stroke();
}

export function drawFrame(ctx: CanvasRenderingContext2D, project: Project, time: number, sources: FrameSources, words: { readonly hidden?: string | null; readonly onBox?: (id: string, box: Box) => void } = {}): void {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, width, height);
  const active = (kind: Item["kind"]): Item[] =>
    project.tracks.flatMap((track) => track.items.filter((item) => item.kind === kind && isActive(item, time)));

  const bubbles = project.tracks.flatMap((track) =>
    track.items.flatMap((item) => {
      const bubble = bubbleOf(track, item);
      return bubble && isActive(item, time) ? [{ item, bubble }] : [];
    }),
  );
  const inBubble = new Set(bubbles.map(({ item }) => item.id));

  for (const item of active("video")) {
    if (inBubble.has(item.id)) continue;
    const frame = sources.video(item.id);
    if (!frame) continue;
    withMotion(ctx, item, time, () => {
      const a = animatedAt(item, time - item.start);
      ctx.translate((a.x ?? 0.5) * width, (a.y ?? 0.5) * height);
      ctx.scale(a.scale, a.scale);
      ctx.translate(-width / 2, -height / 2);
      drawContained(ctx, frame);
    });
  }
  if (active("video").some((item) => !inBubble.has(item.id) && madeByAI(project, item) && sources.video(item.id))) drawGrain(ctx, time);
  for (const item of active("image")) {
    if (item.kind !== "image") continue;
    const image = sources.image(item.src);
    if (!image || !image.complete || image.naturalWidth === 0) continue;
    withMotion(ctx, item, time, () => {
      const a = animatedAt(item, time - item.start);
      const w = width * item.scale * a.scale;
      const h = (image.naturalHeight / image.naturalWidth) * w;
      ctx.drawImage(image, (a.x ?? item.x) * width - w / 2, (a.y ?? item.y) * height - h / 2, w, h);
    });
  }
  for (const { item, bubble } of bubbles) {
    const frame = bubble.hidden ? undefined : sources.video(item.id);
    if (frame) withMotion(ctx, item, time, () => drawBubble(ctx, frame, bubble));
  }
  for (const item of [...active("text"), ...active("caption")]) {
    if ((item.kind !== "caption" && item.kind !== "text") || item.id === words.hidden) continue;
    withMotion(ctx, item, time, () => {
      const a = animatedAt(item, time - item.start);
      drawCaption(ctx, item, project, time, { x: a.x, y: a.y, scale: a.scale }, (box) => words.onBox?.(item.id, box));
    });
  }
}
