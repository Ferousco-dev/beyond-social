const RELOADED_KEY = "bs:reloaded-for-new-version";
const ONCE_EVERY_MS = 60_000;

/**
 * Whether a page broke only because the site was updated while it was open: the
 * file it asked for belongs to the version before. Nothing is wrong with what
 * the person was doing, and their unfinished video is kept in the browser.
 */
export function isFromOldVersion(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.name === "ChunkLoadError" || error.name === "UnrecognizedActionError" || /loading (css )?chunk|dynamically imported module|failed to find server action/i.test(error.message);
}

/** Opens the page again on the new version. At most once a minute, so a file that is really missing cannot loop. True when it did. */
export function reopenOnNewVersion(error: unknown, store: Pick<Storage, "getItem" | "setItem">, now: number, reload: () => void): boolean {
  if (!isFromOldVersion(error)) return false;
  try {
    if (now - Number(store.getItem(RELOADED_KEY) ?? 0) < ONCE_EVERY_MS) return false;
    store.setItem(RELOADED_KEY, String(now));
  } catch {
    return false;
  }
  reload();
  return true;
}
