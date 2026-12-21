import { type Route } from "next";
import Link from "next/link";
import { type ReactNode } from "react";

/** Where to send someone whose request was stopped by a limit, by the reason the server gave. */
const HELP: Readonly<Record<string, { readonly href: string; readonly label: string }>> = {
  upgrade_required: { href: "/pricing#pricing", label: "See plans" },
  insufficient_credits: { href: "/dashboard/settings/billing", label: "Get more credits" },
  daily_limit: { href: "/dashboard/settings/billing", label: "See your credits" },
};

export function ErrorHelp({ code, className }: { readonly code?: string; readonly className?: string }): ReactNode {
  const help = code ? HELP[code] : undefined;
  if (!help) return null;
  return (
    <Link href={help.href as Route} className={className ?? "text-sm font-medium text-ink underline underline-offset-2"}>
      {help.label}
    </Link>
  );
}
