"use client";

import { type ReactNode } from "react";

import { useRouteProgress } from "../hooks/use-route-progress";

/**
 * A small light sliding across the top of the header while a page is opening.
 * It never shows an amount, because the router does not know one.
 */
export function RouteProgress(): ReactNode {
  if (!useRouteProgress()) return null;
  return (
    <div role="progressbar" aria-label="Loading page" className="pointer-events-none absolute inset-x-0 top-0 h-0.5 overflow-hidden">
      <div className="bs-page-light h-full w-1/4 rounded-full bg-gradient-to-r from-transparent via-primary to-transparent" />
    </div>
  );
}
