import assert from "node:assert/strict";
import { test } from "node:test";

import { hasOtherCurrency, moneyDays } from "./spend-days.ts";

const today = new Date("2026-12-16T12:00:00Z");
const pay = (date: string, packCents: number, refundCents = 0, currency = "usd") => ({ date, currency, subscriptionCents: 0, packCents, refundCents });

test("each day has money in and AI cost, with zero on quiet days", () => {
  const days = moneyDays(3, [{ date: "2026-12-15", estimatedCostUsd: 1.5 }], [pay("2026-12-16", 1900), pay("2026-12-16", 500, 200)], today);
  assert.deepEqual(days, [
    { date: "2026-12-14", revenue: 0, cost: 0 },
    { date: "2026-12-15", revenue: 0, cost: 1.5 },
    { date: "2026-12-16", revenue: 22, cost: 0 },
  ]);
});

test("money in another currency is kept out of the dollar chart, and flagged", () => {
  const rows = [pay("2026-12-16", 1000, 0, "eur")];
  assert.equal(moneyDays(1, [], rows, today)[0]?.revenue, 0);
  assert.equal(hasOtherCurrency(rows), true);
  assert.equal(hasOtherCurrency([pay("2026-12-16", 1000)]), false);
});
