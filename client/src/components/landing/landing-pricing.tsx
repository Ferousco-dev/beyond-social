import { Check } from "@/components/icons";
import { type ReactNode } from "react";

import { startSubscription } from "@/features/billing/actions";
import { formatPrice, perCredit } from "@/features/billing/format";
import { RedirectButton } from "@/features/billing/redirect-button";
import { goApi } from "@/lib/go-api/client";
import { packsResponse, plansResponse, type PlanInfo } from "@/lib/go-api/schemas";
import { FREE_SIGNUP_CREDITS } from "@/lib/marketing/credits";
import Link from "next/link";


function Feature({ children }: { children: ReactNode }): ReactNode {
  return (
    <li className="bs-pr-item">
      <span className="bs-pr-check">
        <Check className="size-3" strokeWidth={2.8} aria-hidden />
      </span>
      <span>{children}</span>
    </li>
  );
}

function freeFeatures(plan: PlanInfo | null): string[] {
  const credits = plan?.free_credits || FREE_SIGNUP_CREDITS;
  const searches = plan?.free_searches_per_day ?? 3;
  const results = plan?.free_search_results ?? 10;
  return [
    `${credits} credits to start`,
    `${searches} searches a day, ${results} results each`,
    "Every action uses credits",
  ];
}

/**
 * Pricing: a Free plan paid in credits and a Pro plan paid by the month. The
 * prices and limits are read from the server, so the admin's numbers are what show.
 */
export async function LandingPricing(): Promise<ReactNode> {
  const [plans, packs] = await Promise.all([goApi("/api/v1/plans", plansResponse, { anonymous: true }), goApi("/api/v1/packs", packsResponse, { anonymous: true })]);
  const plan = plans.ok ? plans.data.data : null;
  const list = packs.ok ? packs.data.data : [];
  const price = formatPrice(plan?.pro_price_cents ?? 2000, "usd");

  return (
    <section id="pricing" aria-labelledby="pricing-title" className="bs-section">
      <header className="bs-center-head">
        <span className="bs-tag">Pricing</span>
        <h2 id="pricing-title" className="bs-title">
          Start free.
          <br />
          Upgrade when you are ready.
        </h2>
      </header>

      <div className="bs-pr-grid two">
        <article className="bs-pr-card">
          <div className="bs-pr-head">
            <h3 className="bs-pr-name">Free</h3>
            <span className="bs-pr-pill">No card needed</span>
          </div>
          <div className="bs-pr-price">
            <span className="bs-pr-amount">$0</span>
            <span className="bs-pr-period">/ forever</span>
          </div>
          <p className="bs-pr-line">Credits to try everything once.</p>
          <ul className="bs-pr-list">
            {freeFeatures(plan).map((text) => (
              <Feature key={text}>{text}</Feature>
            ))}
          </ul>
          <Link href="/signup" className="bs-btn-outline bs-pr-btn">
            Start free
          </Link>
        </article>

        <article className="bs-pr-card main">
          <div className="bs-pr-head">
            <h3 className="bs-pr-name">Pro</h3>
            <span className="bs-pr-pill live">Most popular</span>
          </div>
          <div className="bs-pr-price">
            <span className="bs-pr-amount">{price}</span>
            <span className="bs-pr-period">/ month</span>
          </div>
          <p className="bs-pr-line">For posting every day without counting credits.</p>
          <ul className="bs-pr-list">
            <Feature>No credits to count</Feature>
            <Feature>A usage limit that refills every five hours, plus a weekly limit</Feature>
            <Feature>No daily search limits</Feature>
            <Feature>Buy credits to keep going when a limit is full</Feature>
          </ul>
          <div className="bs-pr-btn">
            <RedirectButton action={startSubscription} signedOutHref="/signup" className="home-btn-brand w-full">
              Upgrade to Pro
            </RedirectButton>
          </div>
        </article>
      </div>

      <p className="bs-pr-note">Cancel any time from your billing page.</p>

      {list.length > 0 ? (
        <div className="mx-auto mt-16 max-w-[1080px]">
          <h3 className="text-center text-[17px] font-bold tracking-[-0.02em] text-[#0a1a38]">Credit packs for Pro members</h3>
          <p className="mt-1 text-center text-[14.5px] text-[#516283]">When a limit is full, wait for it to refill or use credits to keep working.</p>
          <ul aria-label="Credit packs" className="mx-auto mt-6 grid max-w-[760px] gap-4 sm:grid-cols-3">
            {list.map((pack) => (
              <li key={pack.id} className="bs-pr-card items-center !p-6 text-center">
                <h4 className="text-[13px] font-bold text-[#516283]">{pack.name}</h4>
                <p className="mt-2 text-[30px] font-bold tabular-nums tracking-[-0.03em] text-[#0a1a38]">{pack.credits.toLocaleString("en-US")}</p>
                <p className="text-[13px] text-[#516283]">credits</p>
                <p className="mt-3 text-[17px] font-bold text-[#0a1a38]">{formatPrice(pack.price_cents, pack.currency)}</p>
                <p className="text-[12px] text-[#516283]">{perCredit(pack.price_cents, pack.credits, pack.currency)} per credit</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
