import { useState } from "react";

/** The tabs opened so far, with the current one added. */
export function withOpened<T>(opened: ReadonlySet<T>, current: T): ReadonlySet<T> {
  return opened.has(current) ? opened : new Set([...opened, current]);
}

/**
 * Tabs that have been opened stay mounted, only hidden, so work they started
 * (a job being followed, a reply on its way) keeps going while another tab is
 * shown. A tab is first mounted when it is first opened.
 */
export function useOpened<T>(current: T): ReadonlySet<T> {
  const [opened, setOpened] = useState<ReadonlySet<T>>(() => new Set([current]));
  const next = withOpened(opened, current);
  if (next !== opened) setOpened(next);
  return next;
}
