"use client";

import { useEffect, useRef } from "react";

import { reopenOnNewVersion } from "@/lib/errors/old-version";
import { reportPageError } from "@/lib/errors/report-action";
import { firstFrames } from "@/lib/errors/stack";

/** Stops the page behind from scrolling while `locked` is true, and always lets go. */
export function useBodyScrollLock(locked: boolean): void {
  useEffect(() => {
    if (!locked) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [locked]);
}

/** Logs an error that reached an error screen and tells us about it, once per error. A page the site was updated under opens again instead. */
export function useReportError(error: unknown): void {
  useEffect(() => {
    if (reopenOnNewVersion(error, window.sessionStorage, Date.now(), () => window.location.reload())) return;
    console.error(error);
    const details = error instanceof Error ? error : new Error(String(error));
    const digest = "digest" in details && typeof details.digest === "string" ? details.digest : "";
    void reportPageError({
      page: window.location.pathname.slice(0, 300),
      message: `${details.name}: ${details.message}${firstFrames(details.stack)}`.slice(0, 1000),
      digest: digest.slice(0, 100),
    }).catch(() => undefined);
  }, [error]);
}

/**
 * One-off work when a screen opens: a prefetch, a first check, a registration.
 * Runs once after the first render (twice in development's strict mode, so it
 * must be safe to repeat). Return a function to undo it when the screen closes.
 */
export function useOnMount(task: () => void | (() => void)): void {
  const first = useRef(task);
  useEffect(() => first.current(), []);
}
