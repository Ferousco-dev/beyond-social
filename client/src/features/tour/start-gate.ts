/** How long the tour waits for its first target before giving up for this visit. */
export const TOUR_START_LIMIT_MS = 3_000;

/**
 * Whether the tour may open now. It never opens once the person has started
 * using the page, and never late: a tour that appears seconds in catches a
 * click meant for the page. It tries again on the next visit.
 */
export function mayStartTour(elapsedMs: number, interacted: boolean): boolean {
  return !interacted && elapsedMs <= TOUR_START_LIMIT_MS;
}
