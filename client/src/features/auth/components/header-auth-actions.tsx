"use client";

import { type Route } from "next";
import Link from "next/link";
import { useSyncExternalStore } from "react";

import { ArrowRight } from "@/components/icons";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/**
 * The header's account actions.
 *
 * Resolved on the client rather than on the server, deliberately. The landing
 * page is statically rendered, and reading the session during render would make
 * every visit dynamic to change two links on the most-visited page in the
 * product. `getSession` reads the existing cookie without a network round trip,
 * so the swap happens almost immediately.
 *
 * The cost is one frame where the state is unknown. That frame renders a
 * fixed-width placeholder rather than the signed-out links, because guessing
 * wrong and then correcting is what produces the flash of "Sign in" that a
 * signed-in user notices.
 *
 * This is not a security boundary. A signed-out visitor who somehow saw the
 * dashboard link would still be redirected by the middleware.
 */

type AuthState = "unknown" | "signed-in" | "signed-out";

/** Without a backend there is no session to have, so there is nothing to resolve and no placeholder. */
const FIRST_STATE: AuthState = isSupabaseConfigured ? "unknown" : "signed-out";
let session: AuthState = FIRST_STATE;
const readSession = (): AuthState => session;

/** Reads the session from the cookie, then follows it, so signing out in another tab updates the header. */
function watchSession(onChange: () => void): () => void {
  if (!isSupabaseConfigured) return () => undefined;
  const supabase = createClient();
  let active = true;
  const settle = (signedIn: boolean): void => {
    session = signedIn ? "signed-in" : "signed-out";
    if (active) onChange();
  };
  void supabase.auth.getSession().then(({ data }) => settle(data.session !== null));
  const { data: subscription } = supabase.auth.onAuthStateChange((_event, current) => settle(current !== null));
  return () => {
    active = false;
    subscription.subscription.unsubscribe();
  };
}

export function HeaderAuthActions({
  compact = false,
  /** The mobile sheet stacks full-width buttons instead of inline links. */
  stacked = false,
  /** Closes the mobile sheet when a link is followed. */
  onNavigate,
}: {
  compact?: boolean;
  stacked?: boolean;
  onNavigate?: () => void;
}) {
  const state = useSyncExternalStore(watchSession, readSession, () => FIRST_STATE);

  const primary = stacked ? "header-cta stacked" : "header-cta";
  const arrow = <ArrowRight className="size-4" strokeWidth={2.2} />;

  if (state === "unknown") {
    // Holds the space the resolved links will occupy, so nothing shifts when
    // they arrive.
    return <span aria-hidden className={stacked ? "h-[6.5rem]" : "h-10 w-[11rem]"} />;
  }

  if (state === "signed-in") {
    return (
      <Link href={"/dashboard/new" as Route} onClick={onNavigate} className={primary}>
        Open dashboard {arrow}
      </Link>
    );
  }

  return (
    <>
      <Link
        href="/login"
        onClick={onNavigate}
        className={cn(
          stacked
            ? "rounded-full border border-hairline px-4 py-2.5 text-center text-sm font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            : "rounded-full px-3.5 py-2 text-sm text-ink-soft transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
          !stacked && compact && "hidden lg:inline-flex",
        )}
      >
        Sign in
      </Link>
      <Link href="/signup" onClick={onNavigate} className={primary}>
        Start free {arrow}
      </Link>
    </>
  );
}
