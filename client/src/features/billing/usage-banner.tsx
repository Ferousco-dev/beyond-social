import { type Route } from "next";
import Link from "next/link";
import { type ReactNode } from "react";

import { type Credits } from "@/lib/dashboard/data";

/** Credits at or below this are worth a warning. */
const LOW_CREDITS = 20;

const STRIP =
  "mx-auto mt-2 flex w-full max-w-3xl flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-hairline bg-paper px-4 py-2.5 text-sm text-ink-soft";
const LINK = "font-medium text-ink underline underline-offset-2";

/**
 * A quiet strip across the top, shown only when someone is about to run out of
 * credits. It says what to do, and is gone the rest of the time.
 */
export function UsageBanner({
  credits,
}: {
  credits: Credits | null;
}): ReactNode {
  if (!credits || credits.balance > LOW_CREDITS) return null;
  return (
    <div role="status" className={STRIP}>
      <span>
        {credits.balance === 0
          ? "You are out of credits."
          : `You have ${credits.balance} credits left.`}
      </span>
      {credits.plan === "free" ? (
        <Link href={"/pricing#pricing" as Route} className={LINK}>
          See plans to keep going
        </Link>
      ) : (
        <Link href={"/dashboard/settings/billing" as Route} className={LINK}>
          Buy more credits
        </Link>
      )}
    </div>
  );
}
