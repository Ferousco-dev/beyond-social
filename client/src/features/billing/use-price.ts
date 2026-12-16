"use client";

import { useState } from "react";

import { useLoad } from "@/lib/hooks/use-load";
import { readPrices } from "@/lib/parallel-calls/calls";

let shared: Promise<Record<string, number>> | null = null;

/** Read once per page and shared by every paid button; a failed read is tried again on the next ask. */
function loadPrices(): Promise<Record<string, number>> {
  shared ??= readPrices().then((prices) => {
    if (!prices) throw new Error("prices unavailable");
    return prices;
  });
  shared.catch(() => {
    shared = null;
  });
  return shared;
}

export type Price = { readonly state: "loading" } | { readonly state: "ready"; readonly credits: number } | { readonly state: "unavailable"; readonly retry: () => void };

/**
 * What one action costs this person now. A paid button shows it and stays
 * off until it is known, so nothing is spent without the price on screen.
 */
export function usePrice(action: string): Price {
  const [attempt, setAttempt] = useState(0);
  const loaded = useLoad(loadPrices, `prices#${attempt}`);
  if (loaded.status === "done") {
    const credits = loaded.value[action];
    if (credits !== undefined) return { state: "ready", credits };
  }
  if (loaded.status === "done" || loaded.status === "failed") return { state: "unavailable", retry: () => setAttempt((n) => n + 1) };
  return { state: "loading" };
}
