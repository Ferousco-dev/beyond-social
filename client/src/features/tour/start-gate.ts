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

/** Where a signed-in person lands, and so where a new person is found. */
export const LANDING_PAGE = "/dashboard/new";

/**
 * Whether someone who has not begun the tour is taken to the page it starts
 * on. Only from the landing page, only before the first step, and only once:
 * a person who leaves the tour's page is never pulled back to it.
 */
export function sendsToStart(progress: { readonly step: number; readonly done: boolean }, pathname: string, startPage: string, alreadySent: boolean): boolean {
  return !progress.done && progress.step === 0 && !alreadySent && pathname === LANDING_PAGE && startPage !== LANDING_PAGE;
}
