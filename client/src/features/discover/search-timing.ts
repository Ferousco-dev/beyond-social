/**
 * How long the browser waits for one search. The API gives up on a search five
 * minutes after it starts (maxAge in server/internal/discovery/processor.go),
 * so this is that plus room for the last check, and the page never gives up on
 * a search the server is still running.
 */
export const SEARCH_WAIT_MS = 6 * 60_000;

/** How long a search usually takes, for the progress bar. Most finish well inside this. */
export const TYPICAL_SEARCH_SECONDS = 40;

/** After this long the button says the search is still going. */
export const SLOW_SEARCH_MS = 45_000;
