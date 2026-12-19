import { type Metadata } from "next";
import { type Route } from "next";
import Link from "next/link";
import { type ReactNode } from "react";

import { PackForm } from "@/features/admin-console/components/pack-form";
import { PlanForm } from "@/features/admin-console/components/plan-form";
import { goApi } from "@/lib/go-api/client";
import { adminPlansResponse, packsResponse } from "@/lib/go-api/schemas";

export const metadata: Metadata = { title: "Admin · Plans and packs" };

export default async function AdminPacksPage(): Promise<ReactNode> {
  const [result, plans] = await Promise.all([goApi("/api/v1/admin/packs", packsResponse), goApi("/api/v1/admin/plans", adminPlansResponse)]);
  if (!result.ok) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {result.message}
      </p>
    );
  }

  return (
    <div>
      <h1 className="text-xl font-semibold tracking-tight text-ink">Plans</h1>
      <p className="mt-1 text-sm text-ink-soft">Prices are in Singapore dollars. A change applies to new payments; card members keep the price they joined at.</p>
      {plans.ok ? (
        <ul className="mt-4 divide-y divide-hairline rounded-xl border border-hairline bg-paper">
          {plans.data.data.map((plan) => (
            <PlanForm key={plan.id} plan={plan} />
          ))}
        </ul>
      ) : (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {plans.message}
        </p>
      )}

      <h2 className="mt-10 text-xl font-semibold tracking-tight text-ink">Credit packs</h2>
      <p className="mt-1 text-sm text-ink-soft">
        Turn a pack off to stop selling it without losing past purchases. Payments need the Stripe keys on the{" "}
        <Link href={"/dashboard/admin/providers" as Route} className="text-ink underline">
          provider keys
        </Link>{" "}
        page.
      </p>
      <ul className="mt-6 divide-y divide-hairline rounded-xl border border-hairline bg-paper">
        {result.data.data.map((pack) => (
          <PackForm key={pack.id} pack={pack} />
        ))}
        <PackForm pack={null} />
      </ul>
    </div>
  );
}
