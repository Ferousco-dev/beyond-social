import { type Metadata } from "next";
import Link from "next/link";
import { type ReactNode } from "react";

import { AutoRefresh } from "@/features/billing/auto-refresh";
import { isPaidPlan, planLabel } from "@/features/billing/format";
import { PageShell } from "@/components/landing/page-shell";
import { getCurrentUser } from "@/lib/dashboard/current-user";
import { goApi } from "@/lib/go-api/client";
import { creditsResponse } from "@/lib/go-api/schemas";

export const metadata: Metadata = { title: "Welcome" };

/**
 * Post-checkout activation. Stripe returns here; the page reads the live plan
 * and balance rather than trusting the query string, then opens the dashboard.
 */
export default async function WelcomePage({
  searchParams,
}: {
  searchParams: Promise<{ purchase?: string }>;
}): Promise<ReactNode> {
  const { purchase } = await searchParams;
  const [user, credits] = await Promise.all([getCurrentUser(), goApi("/api/v1/credits", creditsResponse)]);
  const balance = credits.ok ? credits.data.data.balance : null;
  const pro = isPaidPlan(user.plan);
  const boughtCredits = purchase === "credits";
  // Stripe sends the person back before it tells us the payment went through.
  const activating = (purchase === "plan" || purchase === "pro") && !pro;

  return (
    <PageShell
      eyebrow={activating ? "Almost there" : "Payment confirmed"}
      title={activating ? "Activating your plan" : pro && !boughtCredits ? `Welcome to ${planLabel(user.plan)}` : "You're topped up"}
      lede={
        activating
          ? "Your payment went through and your plan is switching on. This page updates by itself, usually within a few seconds."
          : pro && !boughtCredits
          ? "Your plan is active and its credits are in your balance."
          : "Your credits land as soon as the payment confirms, usually within seconds."
      }
    >
      {activating ? <AutoRefresh /> : null}
      <div className="flex flex-col gap-3 rounded-2xl border border-hairline bg-paper p-5">
        <p className="text-sm text-ink-soft">
          Plan <span className="font-medium text-ink">{planLabel(user.plan)}</span>
          {balance !== null ? (
            <>
              {" "}· <span className="font-medium tabular-nums text-ink">{balance}</span> credits available
            </>
          ) : null}
        </p>
        <Link
          href="/dashboard"
          className="btn btn-primary btn-md"
        >
          Open your dashboard
        </Link>
      </div>
    </PageShell>
  );
}
