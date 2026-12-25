"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";

import { useDocumentEvent } from "@/lib/hooks/use-event";
import { useTimeout } from "@/lib/hooks/use-timers";

/** A click that never led anywhere stops showing as loading after this long. */
const GIVE_UP_MS = 60_000;

function isInternalNavigation(event: MouseEvent): boolean {
  if (event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;

  const target = event.target;
  if (!(target instanceof Element)) return false;

  const link = target.closest("a");
  if (!link || link.target === "_blank" || link.hasAttribute("download")) return false;

  const href = link.getAttribute("href");
  if (!href || href.startsWith("#")) return false;

  return link.origin === window.location.origin && link.pathname !== window.location.pathname;
}

/** True from the moment an in-app link is clicked until the new page is on screen. */
export function useRouteProgress(): boolean {
  const pathname = usePathname();
  const [opening, setOpening] = useState(false);
  const [seenPath, setSeenPath] = useState(pathname);

  useDocumentEvent(
    "click",
    (event) => {
      if (isInternalNavigation(event)) setOpening(true);
    },
    true,
  );

  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setOpening(false);
  }
  useTimeout(() => setOpening(false), opening ? GIVE_UP_MS : null, opening);

  return opening;
}
