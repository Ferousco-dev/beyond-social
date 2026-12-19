"use client";

import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type PaidPlan } from "@/lib/go-api/schemas";

import { savePaidPlan } from "../actions";
import { useAdminAction } from "../use-admin-action";

const toDollars = (cents: number): string => (cents / 100).toFixed(2);
const toCents = (dollars: string): number => Math.round(Number(dollars) * 100);

/** One paid plan: its name, monthly credits and both prices. A change applies to new payments only. */
export function PlanForm({ plan }: { readonly plan: PaidPlan }): ReactNode {
  const [name, setName] = useState(plan.name);
  const [credits, setCredits] = useState(String(plan.credits_per_month));
  const [month, setMonth] = useState(toDollars(plan.month_cents));
  const [year, setYear] = useState(toDollars(plan.year_cents));
  const [enabled, setEnabled] = useState(plan.enabled);
  const { pending, error, run } = useAdminAction();

  const save = (): void =>
    run(() =>
      savePaidPlan(plan.id, {
        name, creditsPerMonth: Number(credits), monthCents: toCents(month), yearCents: toCents(year), enabled, sort: plan.sort,
      }),
    );

  return (
    <li className="flex flex-wrap items-end gap-3 p-4">
      <label className="min-w-32 flex-1 text-xs text-ink-soft">
        Name
        <Input className="mt-1 h-8 text-[13px]" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="w-28 text-xs text-ink-soft">
        Credits a month
        <Input className="mt-1 h-8 text-[13px]" inputMode="numeric" value={credits} onChange={(e) => setCredits(e.target.value)} />
      </label>
      <label className="w-28 text-xs text-ink-soft">
        Monthly (S$)
        <Input className="mt-1 h-8 text-[13px]" inputMode="decimal" value={month} onChange={(e) => setMonth(e.target.value)} />
      </label>
      <label className="w-28 text-xs text-ink-soft">
        Yearly (S$)
        <Input className="mt-1 h-8 text-[13px]" inputMode="decimal" value={year} onChange={(e) => setYear(e.target.value)} />
      </label>
      <label className="flex h-8 items-center gap-2 text-[13px] text-ink">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="size-4 accent-primary" />
        For sale
      </label>
      <Button disabled={pending || !name.trim() || !Number(credits) || !(toCents(month) >= 50) || !(toCents(year) >= 50)} onClick={save}>
        Save
      </Button>
      {error ? (
        <p role="alert" className="w-full text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </li>
  );
}
