import { type Metadata, type Route } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { startSubscription } from "@/features/billing/actions";
import { formatPrice, isPaidPlan } from "@/features/billing/format";
import { RedirectButton } from "@/features/billing/redirect-button";
import { getCurrentUser } from "@/lib/dashboard/current-user";
import { goApi } from "@/lib/go-api/client";
import { plansResponse } from "@/lib/go-api/schemas";

export const metadata: Metadata = { title: "Checkout" };
export const dynamic = "force-dynamic";

const INTERVALS = new Set(["month", "year"]);

export default async function CheckoutPage({ params }: { params: Promise<{ plan: string; interval: string }> }) {
  const { plan: id, interval } = await params;
  if (!/^[a-z]{3,20}$/.test(id) || !INTERVALS.has(interval)) notFound();
  const period = interval === "year" ? "year" : "month";

  const [user, plans] = await Promise.all([getCurrentUser(), goApi("/api/v1/plans", plansResponse, { anonymous: true })]);
  if (isPaidPlan(user.plan)) redirect("/dashboard/settings/billing");
  const plan = plans.ok ? plans.data.data.plans.find((p) => p.id === id) : undefined;
  if (!plan) notFound();

  const price = period === "year" ? plan.year_cents : plan.month_cents;
  const credits = period === "year" ? plan.credits_per_month * 12 : plan.credits_per_month;

  return (
    <section className="mx-auto mt-6 max-w-md space-y-5 lg:mt-8">
      <div className="rounded-xl border border-hairline bg-paper p-5">
        <h2 className="text-sm font-semibold text-ink">{plan.name}</h2>
        <p className="mt-3 text-2xl font-semibold text-ink">
          {formatPrice(price, plan.currency)}
          <span className="text-sm font-normal text-ink-soft"> / {period}</span>
        </p>
        <p className="mt-1 text-sm text-ink-soft">{credits.toLocaleString("en-US")} credits</p>
      </div>

      <div className="flex flex-col gap-3">
        <RedirectButton action={startSubscription.bind(null, { plan: plan.id, interval: period, method: "card" })} className="w-full">
          Pay by card
        </RedirectButton>
        <RedirectButton action={startSubscription.bind(null, { plan: plan.id, interval: period, method: "paynow" })} variant="outline" className="w-full">
          PayNow
        </RedirectButton>
        <p className="text-center text-xs text-ink-soft">Card renews by itself. PayNow pays for one {period}.</p>
      </div>

      <Link href={"/pricing#pricing" as Route} className="block text-center text-sm text-ink-soft underline">
        Choose another plan
      </Link>
    </section>
  );
}
