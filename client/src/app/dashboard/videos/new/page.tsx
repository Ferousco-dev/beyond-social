import { type Metadata } from "next";
import { type ReactNode } from "react";

import { formatPrice } from "@/features/billing/format";
import { getCurrentUser } from "@/lib/dashboard/current-user";
import { goApi } from "@/lib/go-api/client";
import { plansResponse } from "@/lib/go-api/schemas";
import { MakeVideo } from "@/features/check-video/components/make-video";

export const metadata: Metadata = { title: "Your video" };

/** Where a video is checked before it is made. What it is about arrives from New Video through the browser. */
export default async function VideosNewPage(): Promise<ReactNode> {
  const [user, plans] = await Promise.all([
    getCurrentUser(),
    goApi("/api/v1/plans", plansResponse, { anonymous: true }),
  ]);
  // Only a Free member is shown the upgrade offer, and only when the price is known.
  const cheapest = plans.ok ? plans.data.data.plans.reduce<{ cents: number; currency: string } | null>((low, p) => (low && low.cents <= p.month_cents ? low : { cents: p.month_cents, currency: p.currency }), null) : null;
  const proPrice = user.plan === "free" && cheapest ? formatPrice(cheapest.cents, cheapest.currency) : null;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:py-10">
      <MakeVideo balance={user.credits} proPrice={proPrice} />
    </div>
  );
}
