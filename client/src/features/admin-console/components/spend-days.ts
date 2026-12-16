/** The periods AI spend can show, in days. Plain values, so server and browser code can both read them. */
export const WINDOWS = [7, 30, 90] as const;
export type Window = (typeof WINDOWS)[number];

export interface SpendDay {
  readonly date: string;
  readonly cost: number;
}

/** Every day of the window, oldest first, with zero where nothing was spent. */
export function everyDay(days: number, rows: readonly { date: string; estimatedCostUsd: number }[]): SpendDay[] {
  const byDate = new Map(rows.map((row) => [row.date.slice(0, 10), row.estimatedCostUsd]));
  const today = new Date();
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - (days - 1 - index)));
    const key = date.toISOString().slice(0, 10);
    return { date: key, cost: byDate.get(key) ?? 0 };
  });
}

export interface MoneyDay {
  readonly date: string;
  readonly revenue: number;
  readonly cost: number;
}

export interface RevenueRow {
  readonly date: string;
  readonly currency: string;
  readonly subscriptionCents: number;
  readonly packCents: number;
  readonly refundCents: number;
}

/**
 * Every day of the window, oldest first: money in (memberships and credit
 * packs less refunds, in US dollars) beside the AI cost. Payments in another
 * currency are left out, since cost is in dollars.
 */
export function moneyDays(
  days: number,
  costs: readonly { date: string; estimatedCostUsd: number }[],
  revenue: readonly RevenueRow[],
  today: Date = new Date(),
): MoneyDay[] {
  const cost = new Map(costs.map((row) => [row.date.slice(0, 10), row.estimatedCostUsd]));
  const income = new Map<string, number>();
  for (const row of revenue) {
    if (row.currency.toLowerCase() !== "usd") continue;
    const key = row.date.slice(0, 10);
    income.set(key, (income.get(key) ?? 0) + (row.subscriptionCents + row.packCents - row.refundCents) / 100);
  }
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - (days - 1 - index)));
    const key = date.toISOString().slice(0, 10);
    return { date: key, revenue: income.get(key) ?? 0, cost: cost.get(key) ?? 0 };
  });
}

/** True when some money came in another currency and is not in the chart. */
export function hasOtherCurrency(revenue: readonly RevenueRow[]): boolean {
  return revenue.some((row) => row.currency.toLowerCase() !== "usd" && row.subscriptionCents + row.packCents - row.refundCents !== 0);
}
