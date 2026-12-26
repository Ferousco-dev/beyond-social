"use client";

import { useSyncExternalStore } from "react";

import { draftSummary, type DraftSummary } from "./draft";

function subscribe(listener: () => void): () => void {
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}

/** The unfinished video saved in this browser. */
export function useDraft(): DraftSummary | null {
  return useSyncExternalStore(subscribe, draftSummary, () => null);
}
