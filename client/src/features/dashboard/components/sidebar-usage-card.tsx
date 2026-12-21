"use client";

import { ChevronRight } from "@/components/icons";
import { type Route } from "next";
import Link from "next/link";
import { type ReactNode } from "react";

import { useLiveBalance } from "@/features/billing/live-balance";
import { type Credits } from "@/lib/dashboard/data";
import { cn } from "@/lib/utils";

/** At or below this many credits the balance is worth acting on. */
const LOW_BALANCE = 10;

const LINK =
  "mt-3 flex h-9 items-center justify-between rounded-xl bg-cloud px-3 text-sm font-medium text-ink transition-colors hover:bg-hairline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function CreditsLeft({
  balance: initial,
  free,
}: {
  balance: number;
  free: boolean;
}): ReactNode {
  const balance = useLiveBalance(initial);
  const low = balance <= LOW_BALANCE;
  return (
    <>
      <p className="text-xs font-medium text-ink-soft">Credits</p>
      <p className="mt-2 flex items-baseline gap-1.5">
        <span
          className={cn(
            "text-3xl font-semibold tracking-tight tabular-nums",
            low ? "text-warning" : "text-primary",
          )}
        >
          {balance}
        </span>
        <span className="text-sm text-ink-soft">available</span>
      </p>
      {free ? (
        <Link
          href={"/pricing#pricing" as Route}
          className="btn btn-primary btn-md mt-3 flex"
        >
          See plans
        </Link>
      ) : null}
      <Link href={"/dashboard/settings/billing" as Route} className={LINK}>
        Credit history
        <ChevronRight className="size-4 text-ink-soft" aria-hidden />
      </Link>
    </>
  );
}

/** Where someone stands, at rest in the sidebar: their credits, and a way to upgrade on Free. */
export function SidebarUsageCard({ credits }: { credits: Credits }): ReactNode {
  return (
    <div className="mx-2 mb-3 rounded-2xl border border-hairline bg-canvas p-4">
      <CreditsLeft balance={credits.balance} free={credits.plan === "free"} />
    </div>
  );
}
