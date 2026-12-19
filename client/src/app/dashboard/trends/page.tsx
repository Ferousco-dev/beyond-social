import { type Metadata } from "next";

import { TrendingPanel } from "@/features/new-video/components/trending-panel";
import { getCurrentUser } from "@/lib/dashboard/current-user";
import { goApi } from "@/lib/go-api/client";
import { plansResponse } from "@/lib/go-api/schemas";
import { isPaidPlan } from "@/features/billing/format";

export const metadata: Metadata = { title: "Discover" };
export const dynamic = "force-dynamic";

/**
 * Discover is the same search as "Find trending videos" on New video, so the
 * two never drift apart; here it also offers turning a found video into a new one.
 */
export default async function TrendsPage() {
  const [user, plans] = await Promise.all([getCurrentUser(), goApi("/api/v1/plans", plansResponse, { anonymous: true })]);
  const free = plans.ok ? plans.data.data : null;
  const note = isPaidPlan(user.plan) || !free ? "" : `${free.free_searches_per_day} free searches a day`;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <h1 className="mb-5 text-2xl font-semibold tracking-tight text-ink">Discover</h1>
      <TrendingPanel signupIndustry={user.industry} plan={user.plan} note={note} withTransform />
    </div>
  );
}
