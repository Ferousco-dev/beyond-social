const SHORTEST_MS = 3 * 60 * 1000;
/** About 1 megabit a second, a weak phone connection. */
const SLOW_BYTES_A_SECOND = 125_000;

/** How long an upload may take before it is called dead: longer for a bigger file, so a slow connection can still finish a long video. */
export function uploadLimitMs(bytes: number): number {
  return Math.max(SHORTEST_MS, Math.ceil(bytes / SLOW_BYTES_A_SECOND) * 1000);
}
