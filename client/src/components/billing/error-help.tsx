"use client";

import { type Route } from "next";
import Link from "next/link";
import { type ReactNode } from "react";

import { askForEmailCode, needsEmailCode } from "@/features/auth/email-code";

/** Where to send someone whose request was stopped by a limit, by the reason the server gave. */
const HELP: Readonly<Record<string, { readonly href: string; readonly label: string }>> = {
  upgrade_required: { href: "/pricing#pricing", label: "See plans" },
  insufficient_credits: { href: "/dashboard/settings/billing", label: "Get more credits" },
  setup_unfinished: { href: "/onboarding", label: "Finish setting up" },
  daily_limit: { href: "/dashboard/settings/billing", label: "See your credits" },
};

export function ErrorHelp({ code, className }: { readonly code?: string; readonly className?: string }): ReactNode {
  const look = className ?? "text-sm font-medium text-ink underline underline-offset-2";
  if (needsEmailCode(code)) {
    return (
      <button type="button" onClick={() => askForEmailCode(true)} className={look}>
        Enter your code
      </button>
    );
  }
  const help = code ? HELP[code] : undefined;
  if (!help) return null;
  return (
    <Link href={help.href as Route} className={look}>
      {help.label}
    </Link>
  );
}
