/**
 * True when a request came from a page on this site. Server actions check this
 * themselves; a plain route has to, or another site could make a signed-in
 * person's browser call it.
 */
export function sameOrigin(origin: string | null, host: string | null): boolean {
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
