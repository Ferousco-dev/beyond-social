"use client";

import { useAttached } from "@/lib/hooks/use-attached";

import { bubbleOf, setBubbles, touchesBubble, withBubble } from "../core/bubble.ts";
import { endOf, locate } from "../core/find.ts";
import { SAMPLE_ID, sampleFor } from "../core/sample-caption.ts";
import { restyleCaptions, restyleWords, updateItem } from "../core/ops.ts";
import { type Item } from "../core/types.ts";
import { clamp } from "../lib/format";
import { wordsAt } from "../lib/word-boxes.ts";
import { useStudio } from "../store/editor-store";

/** How close, as a share of the frame, a press must be to count as touching the selected item. */
const REACH = { x: 0.42, y: 0.09 };

type Placed = Extract<Item, { kind: "text" | "caption" | "image" }>;

const centre = (item: Placed): { x: number; y: number } =>
  item.kind === "image" ? { x: item.x, y: item.y } : { x: item.style.x ?? 0.5, y: item.style.y };

/** A press that moves less than this, as a share of the frame, was a tap and not a drag. */
const TAP = 0.012;

/**
 * Words are picked by pressing them. Dragging moves them, all captions
 * together, and pressing words already picked opens them for typing.
 */
function holdWords(event: PointerEvent, id: string, point: (event: PointerEvent) => { x: number; y: number }): void {
  const store = useStudio.getState();
  const sample = id === SAMPLE_ID;
  const found = sample ? sampleFor(store.history.present) : locate(store.history.present, id)?.item;
  if (found?.kind !== "text" && found?.kind !== "caption") return;
  event.preventDefault();
  const picked = store.selection === id;
  if (!sample) {
    store.setPlaying(false);
    store.select(id);
  }
  const start = point(event);
  const origin = centre(found);
  let moved = false;
  const move = (e: PointerEvent): void => {
    const now = point(e);
    if (!moved && Math.hypot(now.x - start.x, now.y - start.y) < TAP) return;
    moved = true;
    const place = { x: clamp(origin.x + now.x - start.x, 0.02, 0.98), y: clamp(origin.y + now.y - start.y, 0.02, 0.98) };
    useStudio.getState().drag((p) => (sample ? restyleCaptions(p, place) : restyleWords(p, id, place)));
  };
  follow(move, () => {
    if (!moved && picked) useStudio.getState().typeOn(id);
  });
}

/**
 * Lets the selected text, caption, picture or bubble be dragged around the preview.
 * A press only grabs it when it lands near the item, so clicking empty frame
 * does nothing instead of throwing the item across the screen.
 */
/** Runs `move` for every pointer move until the pointer lifts, then closes the drag as one undo step. */
function follow(move: (event: PointerEvent) => void, done?: () => void): void {
  const stop = (): void => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", stop);
    window.removeEventListener("pointercancel", stop);
    useStudio.getState().endDrag();
    done?.();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", stop);
  window.addEventListener("pointercancel", stop);
}

export function useCanvasDrag(canvas: HTMLCanvasElement | null): void {
  useAttached(canvas, (canvas) => {
    const point = (e: PointerEvent): { x: number; y: number } => {
      const box = canvas.getBoundingClientRect();
      return { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height };
    };
    const onHover = (event: PointerEvent): void => {
      canvas.style.cursor = wordsAt(point(event)) ? "move" : "";
    };
    const onDown = (event: PointerEvent): void => {
      const words = wordsAt(point(event));
      if (words) return holdWords(event, words, point);
      const { selection, history, currentTime } = useStudio.getState();
      const located = selection ? locate(history.present, selection) : null;
      const found = located?.item;
      if (!found || currentTime < found.start || currentTime >= endOf(found)) return;

      const box = canvas.getBoundingClientRect();
      const at = (e: PointerEvent): { x: number; y: number } => ({ x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height });
      const start = at(event);
      const bubble = located ? bubbleOf(located.track, found) : undefined;
      if (bubble) {
        if (bubble.hidden || !touchesBubble(bubble, start, box.width, box.height)) return;
        event.preventDefault();
        const bubbleId = found.id;
        follow((e) => {
          const now = at(e);
          useStudio.getState().drag((p) => setBubbles(p, bubbleId, withBubble(bubble, { x: bubble.x + now.x - start.x, y: bubble.y + now.y - start.y })));
        });
        return;
      }
      if (found.kind !== "text" && found.kind !== "caption" && found.kind !== "image") return;
      const origin = centre(found);
      const reach = found.kind === "image" ? { x: found.scale / 2 + 0.03, y: found.scale / 2 + 0.03 } : REACH;
      if (Math.abs(start.x - origin.x) > reach.x || Math.abs(start.y - origin.y) > reach.y) return;

      event.preventDefault();
      const id = found.id;
      const move = (e: PointerEvent): void => {
        const now = at(e);
        const x = clamp(origin.x + now.x - start.x, 0.02, 0.98);
        const y = clamp(origin.y + now.y - start.y, 0.02, 0.98);
        useStudio.getState().drag((p) => {
          const item = locate(p, id)?.item;
          if (item?.kind === "image") return updateItem(p, id, { x, y });
          return item?.kind === "text" || item?.kind === "caption" ? updateItem(p, id, { style: { ...item.style, x, y } }) : updateItem(p, id, {});
        });
      };
      follow(move);
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onHover);
    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onHover);
    };
  });
}
