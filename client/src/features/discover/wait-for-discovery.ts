"use client";

import { waitForJob } from "@/lib/go-api/wait-for-job";

import { searchProgress } from "./search-actions";
import { SEARCH_WAIT_MS } from "./search-timing";
import { type DiscoverProgress } from "./types";

export { SEARCH_WAIT_MS, SLOW_SEARCH_MS, TYPICAL_SEARCH_SECONDS } from "./search-timing";

export type DiscoverOutcome = Exclude<DiscoverProgress, { status: "running" }>;

/**
 * Waits for a started search. The API pushes over its WebSocket when the
 * search moves on, and each push triggers one read; a slow read runs as well in
 * case a push is missed.
 */
export async function waitForDiscovery(id: string, alive: () => boolean): Promise<DiscoverOutcome | null> {
  const done = await waitForJob<DiscoverProgress>({
    jobId: id,
    check: () => searchProgress(id),
    isDone: (state) => state.status !== "running",
    timeoutMs: SEARCH_WAIT_MS,
    alive,
    events: "discovery.",
  });
  if (done !== null && done.status !== "running") return done;
  if (!alive()) return null;
  return { status: "error", message: "The search took too long. Try a narrower search." };
}
