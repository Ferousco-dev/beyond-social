export type SaveOutcome = { readonly ok: true } | { readonly ok: false; readonly message: string };

export const SAVE_FAILED = "That did not save. Refresh the page and try again.";

/**
 * Runs a save and always gives an answer. A save that throws (the page is
 * older than the site, or the connection dropped) becomes a message to show,
 * so a form is never left waiting on it.
 */
export async function settle(save: () => Promise<SaveOutcome>): Promise<SaveOutcome> {
  try {
    return await save();
  } catch {
    return { ok: false, message: SAVE_FAILED };
  }
}

/** True when two choices hold the same values, so there is nothing to save. */
export function sameChoice<T>(a: T, b: T): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
