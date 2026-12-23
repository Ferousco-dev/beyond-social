/**
 * What to tell someone when the server behind a page could not get an answer
 * from the API. The call runs on our server, not in their browser, so their
 * internet connection is never the cause: a call that ran out of time is a slow
 * answer, anything else is our side being briefly unreachable.
 */
export function unreachableMessage(error: unknown): string {
  const name = error instanceof Error ? error.name : "";
  if (name === "TimeoutError" || name === "AbortError") return "This is taking longer than usual. Try again in a minute.";
  return "We could not reach Beyond Social just now. Try again in a moment.";
}
