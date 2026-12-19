import { type Metadata, type Route } from "next";
import Link from "next/link";

import { openBillingPortal, startSubscription } from "@/features/billing/actions";
import { CreditHistory } from "@/features/billing/credit-history";
import { formatPrice, isPaidPlan, planLabel } from "@/features/billing/format";
import { PackCard } from "@/features/billing/pack-card";
import { RedirectButton } from "@/features/billing/redirect-button";
import { Receipts } from "@/features/billing/receipts";
import { getCurrentUser } from "@/lib/dashboard/current-user";
import { goApi } from "@/lib/go-api/client";
import { creditsResponse, packsResponse, paymentsResponse, planPaymentsResponse, type PlanPayment } from "@/lib/go-api/schemas";

export const metadata: Metadata = { title: "Plan and billing" };
export const dynamic = "force-dynamic";

function day(iso: string): string {
  return new Date(iso).toLocaleDateString("en-SG", { day: "numeric", month: "long", year: "numeric" });
}

function PlanPayments({ payments }: { payments: readonly PlanPayment[] }) {
  if (payments.length === 0) return null;
  return (
    <ul className="mt-3 divide-y divide-hairline rounded-xl border border-hairline bg-paper">
      {payments.map((p) => (
        <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 text-sm">
          <span className="text-ink">
            {p.plan_name}, one {p.interval} · {p.method === "paynow" ? "PayNow" : "Card"}
            {p.status === "refunded" ? <span className="text-ink-soft"> · refunded</span> : null}
          </span>
          <span className="tabular-nums text-ink-soft">
            {formatPrice(p.amount_cents, p.currency)} · {day(p.created_at)}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default async function BillingSettingsPage({ searchParams }: { searchParams: Promise<{ paid?: string; cancelled?: string }> }) {
  const { paid, cancelled } = await searchParams;
  const [user, payments, planPayments, credits, packs] = await Promise.all([
    getCurrentUser(),
    goApi("/api/v1/credits/payments", paymentsResponse),
    goApi("/api/v1/subscription/payments", planPaymentsResponse),
    goApi("/api/v1/credits", creditsResponse),
    goApi("/api/v1/packs", packsResponse),
  ]);
  const member = isPaidPlan(user.plan);
  const latest = planPayments.ok ? planPayments.data.data.find((p) => p.status === "paid") : undefined;
  const payNow = member && latest?.method === "paynow" && latest.plan === user.plan;

  return (
    <section className="mt-6 space-y-6 lg:mt-8">
      <div className="rounded-xl border border-hairline bg-paper p-5">
        <h2 className="text-sm font-semibold text-ink">Your plan</h2>
        <p className="mt-3 text-2xl font-semibold text-ink">{planLabel(user.plan)}</p>
        <p className="mt-1 text-sm text-ink-soft">
          {!member
            ? "Every action uses credits."
            : payNow && latest?.period_end
              ? `Paid with PayNow until ${day(latest.period_end)}.`
              : "Renews by itself. Cancel any time."}
        </p>
        <div className="mt-4 flex flex-wrap items-start gap-3">
          {!member ? (
            <Link href={"/pricing#pricing" as Route} className="btn btn-primary btn-md">
              See plans
            </Link>
          ) : payNow && latest ? (
            <RedirectButton action={startSubscription.bind(null, { plan: user.plan, interval: latest.interval, method: "paynow" })}>
              Pay another {latest.interval} with PayNow
            </RedirectButton>
          ) : (
            <RedirectButton action={openBillingPortal} variant="outline">
              Manage subscription
            </RedirectButton>
          )}
        </div>
      </div>

      {paid ? (
        <p role="status" className="rounded-lg border border-hairline bg-paper p-3 text-sm text-ink">
          Thank you. Your credits are added as soon as the payment is confirmed, usually within a few seconds. Refresh if the balance has not moved.
        </p>
      ) : null}
      {cancelled ? <p className="text-sm text-ink-soft">The payment was cancelled. You have not been charged.</p> : null}

      {member && packs.ok && packs.data.data.length > 0 ? (
        <ul className="grid gap-3 sm:grid-cols-3">
          {packs.data.data.map((pack, index, all) => (
            <PackCard key={pack.id} pack={pack} highlighted={all.length > 1 && index === 1} />
          ))}
        </ul>
      ) : null}

      <div>
        <h2 className="text-sm font-semibold text-ink">Purchases</h2>
        {planPayments.ok ? <PlanPayments payments={planPayments.data.data} /> : null}
        {payments.ok ? (
          <Receipts payments={payments.data.data} />
        ) : (
          <p role="alert" className="mt-2 text-sm text-destructive">
            We couldn&apos;t load your purchases. Your credits and past payments are safe. Refresh the page to try again.
          </p>
        )}
      </div>

      <div>
        <h2 className="text-sm font-semibold text-ink">Credit history</h2>
        {credits.ok ? <CreditHistory history={credits.data.data.history} /> : <p className="mt-2 text-sm text-destructive">{credits.message}</p>}
      </div>
    </section>
  );
}
