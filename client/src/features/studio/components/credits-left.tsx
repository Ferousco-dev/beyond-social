"use client";

import { type Route } from "next";
import Link from "next/link";

import { useBalance } from "@/features/billing/live-balance";
import { cn } from "@/lib/utils";

/** At or below this many credits the balance is worth acting on, as in the sidebar. */
const LOW_BALANCE = 10;

/** Credits left, kept current after every charge, so a person sees what a paid action leaves them. */
export function CreditsLeft() {
  const balance = useBalance();
  if (balance === null) return null;
  return (
    <Link
      href={"/dashboard/settings/billing" as Route}
      title="Credit history"
      className={cn(
        "inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-medium tabular-nums hover:bg-cloud focus-visible:outline-2 focus-visible:outline-primary",
        balance <= LOW_BALANCE ? "text-warning" : "text-ink-soft",
      )}
    >
      {balance.toLocaleString("en")} <span className="hidden sm:inline">credits</span>
    </Link>
  );
}
