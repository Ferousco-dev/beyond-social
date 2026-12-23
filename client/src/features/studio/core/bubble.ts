import { fail, locate, ok, replaceTrack } from "./find.ts";
import { type Item, type Project, type Result, type Track } from "./types.ts";

type Video = Extract<Item, { kind: "video" }>;

/** A video drawn small in a circle over the main video, like a presenter in the corner. */
export type Bubble = NonNullable<Video["bubble"]>;

export const MIN_BUBBLE_SIZE = 0.12;
export const MAX_BUBBLE_SIZE = 0.9;

/** Where a new bubble sits: the top right corner, clear of the captions and of the buttons apps draw over a video. */
export const DEFAULT_BUBBLE: Bubble = { x: 0.76, y: 0.17, size: 0.36 };

/**
 * The bubble a video is drawn in, or undefined when it fills the frame. A
 * video on the overlay track always sits in one, so it can never cover the
 * main video whole.
 */
export function bubbleOf(track: Pick<Track, "kind">, item: Item): Bubble | undefined {
  if (item.kind !== "video") return undefined;
  return item.bubble ?? (track.kind === "overlay" ? DEFAULT_BUBBLE : undefined);
}

export interface Circle {
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
}

/** The bubble in pixels. Its size is a share of the frame's width, so it stays round in any shape of video. */
export function bubbleCircle(bubble: Bubble, width: number, height: number): Circle {
  return { cx: bubble.x * width, cy: bubble.y * height, radius: (bubble.size * width) / 2 };
}

/**
 * Where a picture is drawn so it fills the circle with nothing left empty.
 * What does not fit is cut from the sides, or mostly from the bottom, because
 * a face sits in the upper part of a talking clip.
 */
export function coverRect(frameWidth: number, frameHeight: number, circle: Circle): { x: number; y: number; w: number; h: number } {
  const side = circle.radius * 2;
  const scale = Math.max(side / frameWidth, side / frameHeight);
  const w = frameWidth * scale;
  const h = frameHeight * scale;
  return { x: circle.cx - w / 2, y: circle.cy - circle.radius - (h - side) * 0.25, w, h };
}

/** Whether a press, given as shares of the frame, lands on the bubble. */
export function touchesBubble(bubble: Bubble, point: { readonly x: number; readonly y: number }, width: number, height: number): boolean {
  const circle = bubbleCircle(bubble, width, height);
  return Math.hypot(point.x * width - circle.cx, point.y * height - circle.cy) <= circle.radius;
}

/** A bubble moved or resized, kept whole inside the frame's bounds. */
export function withBubble(bubble: Bubble, patch: Partial<Bubble>): Bubble {
  const size = Math.min(MAX_BUBBLE_SIZE, Math.max(MIN_BUBBLE_SIZE, patch.size ?? bubble.size));
  const clamp = (value: number): number => Math.min(0.98, Math.max(0.02, value));
  const next: Bubble = { x: clamp(patch.x ?? bubble.x), y: clamp(patch.y ?? bubble.y), size };
  const hidden = patch.hidden ?? bubble.hidden;
  return hidden ? { ...next, hidden: true } : next;
}

/**
 * Sets the bubble of every bubble video on the same track as `itemId`. A
 * presenter talks in several clips, one after another, and moving, resizing
 * or hiding them must hold for the whole video, never jump between clips.
 */
export function setBubbles(project: Project, itemId: string, bubble: Bubble): Result<Project> {
  const found = locate(project, itemId);
  if (!found || !bubbleOf(found.track, found.item)) return fail("That is not a bubble.");
  const next = withBubble(bubble, {});
  return ok(replaceTrack(project, { ...found.track, items: found.track.items.map((item) => (bubbleOf(found.track, item) && item.kind === "video" ? { ...item, bubble: next } : item)) }));
}
