"use client";

import { useEffect, useRef } from "react";

/**
 * Wires behaviour to one element (a canvas, a media element) for as long as
 * that element is on screen: `attach` runs when it arrives and its returned
 * cleanup runs when it goes or is replaced. `attach` may change on every
 * render without re-wiring, so nothing is attached twice by accident.
 */
export function useAttached<T extends EventTarget>(element: T | null, attach: (element: T) => (() => void) | void): void {
  const latest = useRef(attach);
  latest.current = attach;
  useEffect(() => {
    if (!element) return;
    return latest.current(element) ?? undefined;
  }, [element]);
}
