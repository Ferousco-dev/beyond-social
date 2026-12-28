/**
 * One press of Generate, remembered so that a second press for the same video is the same purchase.
 *
 * The server charges once per key. A fresh key on every press means a press that looked failed
 * (a slow reply, a save that did not go through) is charged again when the person tries once more.
 */
export interface Attempt {
  readonly fingerprint: string;
  readonly key: string;
}

function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([name, inner]) => [name, stable(inner)]),
    );
  }
  return value;
}

/**
 * Whether a failed start may still have gone through. These codes mean the server never gave a
 * clear answer (it could not be reached, or its reply could not be read), so the same key is
 * kept and the next press finds the first purchase. Any other failure is a clear no: nothing
 * was bought, and the next press is a new purchase.
 */
export function outcomeUnknown(code: string | undefined): boolean {
  return code === "unavailable" || code === "bad_response" || code === "error";
}

/** Whether the server refused because no video can be made in full right now. Asking again by itself cannot help. */
export function videosPaused(code: string | undefined): boolean {
  return code === "videos_paused";
}

/** The attempt for these answers: the previous one when nothing changed, otherwise a new one. */
export function attemptFor(previous: Attempt | null, values: unknown, newKey: () => string): Attempt {
  const fingerprint = JSON.stringify(stable(values));
  return previous !== null && previous.fingerprint === fingerprint ? previous : { fingerprint, key: newKey() };
}
