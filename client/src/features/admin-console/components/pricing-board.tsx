"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";

import { AlertTriangle, CircleCheck } from "@/components/icons";
import { type PriceRow } from "@/lib/go-api/admin-schemas";
import { cn } from "@/lib/utils";

import { savePrice } from "../actions";
import { CREDIT_USD, PRICE_GROUPS, describeAction, money, perUnit, priceHealth, usd, type PriceLine } from "../pricing-catalog";

type Draft = { readonly credits: string; readonly enabled: boolean };

const wholeNumber = (text: string): number | null => (/^\d{1,6}$/u.test(text.trim()) ? Number(text.trim()) : null);

/**
 * Every price on one board, grouped by what the customer does. Each row says
 * what the customer pays, what it costs us and what we keep, and updates as
 * the credits change. Changes wait in one save bar at the bottom.
 */
export function PricingBoard({ prices }: { readonly prices: readonly PriceRow[] }): ReactNode {
  const router = useRouter();
  const [drafts, setDrafts] = useState<Readonly<Record<string, Draft>>>({});
  const [failed, setFailed] = useState<readonly string[]>([]);
  const [saving, startSaving] = useTransition();

  const current = (price: PriceRow): Draft => drafts[price.action] ?? { credits: String(price.credits), enabled: price.enabled };
  const lines: PriceLine[] = prices.map((price) => {
    const draft = current(price);
    return { action: price.action, credits: wholeNumber(draft.credits) ?? price.credits, costUsd: price.costUsd, enabled: draft.enabled };
  });
  const changed = prices.filter((price) => {
    const draft = drafts[price.action];
    return draft !== undefined && (wholeNumber(draft.credits) !== price.credits || draft.enabled !== price.enabled);
  });
  const invalid = changed.some((price) => wholeNumber(current(price).credits) === null);
  const health = priceHealth(lines);

  const edit = (action: string, draft: Draft): void => setDrafts((all) => ({ ...all, [action]: draft }));

  const save = (): void => {
    setFailed([]);
    startSaving(async () => {
      const results = await Promise.all(
        changed.map(async (price) => {
          const draft = current(price);
          const result = await savePrice(price.action, wholeNumber(draft.credits) ?? price.credits, draft.enabled);
          return { action: price.action, ok: result.ok };
        }),
      );
      const notSaved = results.filter((result) => !result.ok).map((result) => result.action);
      setFailed(notSaved);
      setDrafts((all) => Object.fromEntries(Object.entries(all).filter(([action]) => notSaved.includes(action))));
      router.refresh();
    });
  };

  return (
    <div className="space-y-6 pb-20">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-hairline bg-paper p-4">
        <p className="text-sm text-ink">
          <span className="text-lg font-semibold tabular-nums">Each credit is worth {usd(CREDIT_USD)}</span>
        </p>
        {health.losing.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-success">
            <CircleCheck className="size-4" aria-hidden />
            All {health.on} actions that are on make money
          </p>
        ) : (
          <p className="flex items-center gap-2 text-sm text-destructive" role="alert">
            <AlertTriangle className="size-4" aria-hidden />
            Losing money: {health.losing.map((action) => describeAction(action).name).join(", ")}
          </p>
        )}
      </section>

      {PRICE_GROUPS.map((group) => {
        const rows = prices.filter((price) => describeAction(price.action).group === group);
        if (rows.length === 0) return null;
        return (
          <section key={group} aria-labelledby={`price-group-${group}`}>
            <h2 id={`price-group-${group}`} className="text-sm font-semibold text-ink">
              {group}
            </h2>
            <div className="mt-2 hidden grid-cols-[minmax(0,1fr)_9rem_6rem_6rem_5.5rem] gap-3 px-4 text-xs text-ink-soft md:grid">
              <span />
              <span>Customer pays</span>
              <span>It costs us</span>
              <span>We keep</span>
              <span />
            </div>
            <ul className="mt-1 divide-y divide-hairline rounded-xl border border-hairline bg-paper">
              {rows.map((price) => (
                <PriceRowView
                  key={price.action}
                  price={price}
                  draft={current(price)}
                  failed={failed.includes(price.action)}
                  onChange={(draft) => edit(price.action, draft)}
                />
              ))}
            </ul>
          </section>
        );
      })}

      {changed.length > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-hairline bg-paper/95 px-4 py-3">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
            <p className="text-sm text-ink">
              {changed.length} {changed.length === 1 ? "change" : "changes"}
              {invalid ? <span className="text-destructive"> · use whole numbers</span> : null}
            </p>
            <div className="flex gap-2">
              <button type="button" disabled={saving} onClick={() => setDrafts({})} className="btn btn-ghost btn-md">
                Undo
              </button>
              <button type="button" disabled={saving || invalid} onClick={save} className="btn btn-primary btn-md">
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function PriceRowView({
  price,
  draft,
  failed,
  onChange,
}: {
  readonly price: PriceRow;
  readonly draft: Draft;
  readonly failed: boolean;
  readonly onChange: (draft: Draft) => void;
}): ReactNode {
  const about = describeAction(price.action);
  const credits = wholeNumber(draft.credits);
  const row = money(credits ?? price.credits, price.costUsd);
  const losing = row.keeps < 0;

  return (
    <li className={cn("grid gap-3 px-4 py-3 md:grid-cols-[minmax(0,1fr)_9rem_6rem_6rem_5.5rem] md:items-center", !draft.enabled && "opacity-60")}>
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink">{about.name}</p>
        <p className="mt-0.5 text-xs text-ink-soft">
          {about.gets ? `${about.gets}, ` : ""}
          {perUnit(price.unit)}
        </p>
        {draft.enabled ? null : <p className="mt-0.5 text-xs text-ink">Off: customers can&apos;t use this</p>}
        {failed ? (
          <p role="alert" className="mt-1 text-xs text-destructive">
            Not saved. Try again.
          </p>
        ) : null}
      </div>
      <div className="grid grid-cols-3 gap-3 md:contents">
        <label className="flex flex-col gap-1 text-xs text-ink-soft md:flex-row md:items-center md:gap-2">
          <span className="md:sr-only">Customer pays</span>
          <span className="flex items-center gap-1.5">
            <input
              inputMode="numeric"
              aria-label={`Credits for ${about.name}`}
              aria-invalid={credits === null}
              value={draft.credits}
              onChange={(event) => onChange({ ...draft, credits: event.target.value })}
              className={cn(
                "h-8 w-14 rounded-lg border bg-paper px-2 text-right text-sm tabular-nums text-ink focus:outline-none focus:ring-4 focus:ring-ink/5",
                credits === null ? "border-destructive" : "border-hairline focus:border-ink/30",
              )}
            />
            <span className="tabular-nums">cr · {usd(row.pays)}</span>
          </span>
        </label>
        <p className="flex flex-col gap-1 text-sm tabular-nums text-ink md:block">
          <span className="text-xs text-ink-soft md:sr-only">It costs us</span>
          {usd(row.costs)}
        </p>
        <p className={cn("flex flex-col gap-1 text-sm font-medium tabular-nums md:block", losing ? "text-destructive" : "text-success")}>
          <span className="text-xs font-normal text-ink-soft md:sr-only">We keep</span>
          {losing ? `−${usd(row.keeps)}` : usd(row.keeps)}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={draft.enabled}
        aria-label={`${about.name}: ${draft.enabled ? "customers can use it" : "customers can't use it"}`}
        onClick={() => onChange({ ...draft, enabled: !draft.enabled })}
        className="flex cursor-pointer items-center gap-2 justify-self-start text-xs text-ink-soft focus-visible:outline-2 focus-visible:outline-primary"
      >
        <span className={cn("relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors", draft.enabled ? "bg-primary" : "bg-hairline")}>
          <span className={cn("inline-block size-4 rounded-full bg-white shadow-sm transition-transform", draft.enabled ? "translate-x-[18px]" : "translate-x-0.5")} />
        </span>
        {draft.enabled ? "On" : "Off"}
      </button>
    </li>
  );
}
