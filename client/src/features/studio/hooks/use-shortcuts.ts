"use client";

import { useWindowEvent } from "@/lib/hooks/use-event";

import { keyBelongsToPage } from "../core/shortcut-target.ts";
import { useStudio } from "../store/editor-store";
import { useTimelineActions } from "./use-timeline-actions";

const belongsToPage = (target: EventTarget | null, key: string): boolean =>
  target instanceof HTMLElement &&
  keyBelongsToPage(
    { tag: target.tagName, editable: target.isContentEditable, inDialog: target.closest("[role=dialog], [role=alertdialog], dialog") !== null },
    key,
  );

export function useShortcuts(): void {
  const { split, remove } = useTimelineActions();

  useWindowEvent("keydown", (event) => {
    if (belongsToPage(event.target, event.key)) return;
    const state = useStudio.getState();
    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) state.redo();
      else state.undo();
    } else if (event.key === " ") {
      event.preventDefault();
      state.togglePlay();
    } else if (event.key.toLowerCase() === "b" && !mod) split();
    else if (event.key === "Backspace" || event.key === "Delete") {
      event.preventDefault();
      remove(event.shiftKey);
    } else if (event.key === "ArrowLeft")
      state.seek(state.currentTime - (event.shiftKey ? 1 : 0.1));
    else if (event.key === "ArrowRight")
      state.seek(state.currentTime + (event.shiftKey ? 1 : 0.1));
  });
}
