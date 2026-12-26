/** The purchase key of a video being started, kept so a reload is the same purchase. */
export const ATTEMPT_KEY = "bs:start-attempt";
/** A video that started and was paid for, but whose project has not saved yet. */
export const UNSAVED_KEY = "bs:start-unsaved";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function tab(): Store | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** What was kept under a key in this tab, or nothing. */
export function kept<T>(key: string, store: Store | null = tab()): T | null {
  try {
    const raw = store?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** Keeps a value for this tab, or forgets it when there is none. */
export function keep(key: string, value: unknown, store: Store | null = tab()): void {
  try {
    if (value === null) store?.removeItem(key);
    else store?.setItem(key, JSON.stringify(value));
  } catch {
    return;
  }
}
