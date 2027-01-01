import { Check } from "@/components/icons";
import { type ReactNode } from "react";

import { formatPrice, perCredit } from "@/features/billing/format";
import { PlanPicker } from "@/features/billing/plan-picker";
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
    return [
    `${credits} credits to start`,
    `${searches} searches a day`,
    "Every action uses credits",
  ];
}

/**
 * Pricing: Free, then the paid plans in Singapore dollars. Prices and credits are
 * read from the server, so the admin's numbers are what show.
 */
export async function LandingPricing({ title: Title = "h2" }: { readonly title?: "h1" | "h2" }): Promise<ReactNode> {
  const [plans, packs] = await Promise.all([goApi("/api/v1/plans", plansResponse, { anonymous: true }), goApi("/api/v1/packs", packsResponse, { anonymous: true })]);
  const plan = plans.ok ? plans.data.data : null;
  const list = packs.ok ? packs.data.data : [];

  const free = (
    <article className="bs-pr-card">
      <div className="bs-pr-head">
        <h3 className="bs-pr-name">Free</h3>
        <span className="bs-pr-pill">No card needed</span>
      </div>
      <div className="bs-pr-price">
        <span className="bs-pr-amount">S$0</span>
        <span className="bs-pr-period">/ forever</span>
      </div>
      <p className="bs-pr-line">Try everything once.</p>
      <p className="bs-pr-for">For seeing what your first video looks like before you pay.</p>
      <ul className="bs-pr-list">
        {freeFeatures(plan).map((text) => (
          <Feature key={text}>{text}</Feature>
        ))}
      </ul>
      <Link href="/signup" className="bs-btn-outline bs-pr-btn">
        Start free
      </Link>
    </article>
  );

  return (
    <section id="pricing" aria-labelledby="pricing-title" className="bs-section bs-section-wide">
      <header className="bs-center-head">
        <span className="bs-tag">Pricing</span>
        <Title id="pricing-title" className="bs-title">
          Start free.
          <br />
          Upgrade when you are ready.
        </Title>
      </header>

      <PlanPicker plans={plan?.plans ?? []} free={free} secondCredits={plan?.video_second_credits ?? 0} />

      {list.length > 0 ? (
        <div className="mx-auto mt-16 max-w-[1080px]">
          <h3 className="text-center text-[17px] font-bold tracking-[-0.02em] text-(--bs-ink)">Credit packs for members</h3>
          <p className="mt-1 text-center text-[14.5px] text-(--bs-ink-mute)">Run out before the month ends? Top up.</p>
          <ul aria-label="Credit packs" className="mx-auto mt-6 grid max-w-[760px] gap-4 sm:grid-cols-3">
            {list.map((pack) => (
              <li key={pack.id} className="bs-pr-card items-center !p-6 text-center">
                <h4 className="text-[13px] font-bold text-(--bs-ink-mute)">{pack.name}</h4>
                <p className="mt-2 text-[30px] font-bold tabular-nums tracking-[-0.03em] text-(--bs-ink)">{pack.credits.toLocaleString("en-US")}</p>
                <p className="text-[13px] text-(--bs-ink-mute)">credits</p>
                <p className="mt-3 text-[17px] font-bold text-(--bs-ink)">{formatPrice(pack.price_cents, pack.currency)}</p>
                <p className="text-[12px] text-(--bs-ink-mute)">{perCredit(pack.price_cents, pack.credits, pack.currency)} per credit</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
