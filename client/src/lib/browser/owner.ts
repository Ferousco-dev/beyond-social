const OWNER_KEY = "bs:owner";

/** Choices about the browser itself, not about the person signed in. */
const SHARED: readonly string[] = ["bs:cookie-consent", "bs:last-email", "bs:pending-email", "bs:new-video-hint-dismissed"];

function forget(storage: Storage): void {
  for (const key of Object.keys(storage)) {
    if (key.startsWith("bs:") && !SHARED.includes(key)) storage.removeItem(key);
  }
}

/**
 * Work kept in the browser belongs to one person. When somebody else signs in
 * here, the last person's unfinished work is dropped before they can see it.
 */
export function claimBrowser(userId: string): boolean {
  if (userId === "") return false;
  try {
    if (window.localStorage.getItem(OWNER_KEY) === userId) return false;
    forget(window.localStorage);
    forget(window.sessionStorage);
    window.localStorage.setItem(OWNER_KEY, userId);
    return true;
  } catch {
    return false;
  }
}
