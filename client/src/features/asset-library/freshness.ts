/** How long a link just read from the server is sure to work (server/internal/media reuseWhile). */
export const LINK_LIFE_MS = 20 * 60 * 1000;
/** Read again well before that, so a picture never breaks on screen. */
export const RENEW_AFTER_MS = 12 * 60 * 1000;

/** A page can be opened from the browser's memory, so what came with it is used only this soon after it was read. */
export const SENT_LIFE_MS = 60 * 1000;

export function justSent(readAt: number, now: number): boolean {
  return Math.abs(now - readAt) < SENT_LIFE_MS;
}

/** What to do with files read at `readAt`: show them, show them while reading again, or read again first. */
export function freshness(readAt: number, now: number): "fresh" | "renew" | "expired" {
  const age = now - readAt;
  if (age >= LINK_LIFE_MS) return "expired";
  return age >= RENEW_AFTER_MS ? "renew" : "fresh";
}
