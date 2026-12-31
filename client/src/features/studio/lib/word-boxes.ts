import { type Box } from "./draw-caption.ts";

/** Where each text and caption was last drawn in the preview, as shares of the frame, so a press on the words finds them. */
const boxes = new Map<string, Box>();

export function clearBoxes(): void {
  boxes.clear();
}

export function keepBox(id: string, box: Box, width: number, height: number): void {
  boxes.set(id, { x: box.x / width, y: box.y / height, w: box.w / width, h: box.h / height });
}

/** A finger is wider than thin words, so a press this close still counts. */
const NEAR = { x: 0.03, y: 0.015 };

/** The words under a point, the ones drawn last first. */
export function wordsAt(at: { readonly x: number; readonly y: number }): string | null {
  const hit = [...boxes].reverse().find(([, box]) => at.x >= box.x - NEAR.x && at.x <= box.x + box.w + NEAR.x && at.y >= box.y - NEAR.y && at.y <= box.y + box.h + NEAR.y);
  return hit?.[0] ?? null;
}
