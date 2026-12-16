"use client";

import { useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { type MoneyDay } from "./spend-days";

const HEIGHT = 200;
const AXIS = 48;
const WIDTH = 1000;

const LINES = [
  { key: "revenue", label: "Money in", color: "var(--success)" },
  { key: "cost", label: "AI cost", color: "var(--destructive)" },
] as const;

function dollars(amount: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: Math.abs(amount) < 10 ? 2 : 0 }).format(amount);
}

function day(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

function niceMax(value: number): number {
  if (value <= 0) return 1;
  const step = 10 ** Math.floor(Math.log10(value));
  return Math.ceil(value / step) * step;
}

/**
 * Money in (green) and AI cost (red) per day on one graph, so the gap
 * between them, the profit, is easy to see. Hover a day for its figures.
 */
export function MoneyChart({ days }: { readonly days: readonly MoneyDay[] }): ReactNode {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...days.map((item) => Math.max(item.revenue, item.cost)), 0));
  const grid = [0, 0.5, 1].map((share) => share * max);
  const share = (index: number): number => (days.length < 2 ? 0.5 : index / (days.length - 1));
  const height = (value: number): number => (value / max) * 100;
  const path = (key: "revenue" | "cost"): string =>
    days.map((item, index) => `${index === 0 ? "M" : "L"}${share(index) * WIDTH},${HEIGHT - (height(item[key]) / 100) * HEIGHT}`).join(" ");
  const labelEvery = Math.ceil(days.length / 6);
  const shown = hover === null ? null : days[hover];

  return (
    <div>
      <div className="mb-6 flex flex-wrap gap-4 text-xs text-ink-soft">
        {LINES.map((line) => (
          <span key={line.key} className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded-full" style={{ background: line.color }} aria-hidden />
            {line.label}
          </span>
        ))}
      </div>
      <div className="relative" style={{ height: HEIGHT, marginLeft: AXIS }} onMouseLeave={() => setHover(null)}>
        {grid.map((value) => (
          <div key={value} className="absolute inset-x-0 border-t border-hairline" style={{ bottom: `${height(value)}%` }}>
            <span className="absolute -translate-y-1/2 text-[11px] tabular-nums text-ink-soft" style={{ right: "100%", marginRight: 8 }}>
              {dollars(value)}
            </span>
          </div>
        ))}
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
          {LINES.map((line) => (
            <path key={line.key} d={path(line.key)} fill="none" stroke={line.color} strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        {shown && hover !== null ? (
          <>
            <div className="pointer-events-none absolute inset-y-0 w-px bg-hairline" style={{ left: `${share(hover) * 100}%` }} />
            {LINES.map((line) => (
              <span
                key={line.key}
                className="pointer-events-none absolute size-2 -translate-x-1/2 translate-y-1/2 rounded-full ring-2 ring-paper"
                style={{ left: `${share(hover) * 100}%`, bottom: `${height(shown[line.key])}%`, background: line.color }}
              />
            ))}
            <div
              className={cn(
                "pointer-events-none absolute -top-2 z-10 -translate-y-full whitespace-nowrap rounded-lg border border-hairline bg-paper px-2.5 py-1.5 text-xs shadow-md",
                share(hover) > 0.7 ? "-translate-x-full" : share(hover) < 0.3 ? "" : "-translate-x-1/2",
              )}
              style={{ left: `${share(hover) * 100}%` }}
            >
              <span className="block text-ink-soft">{day(shown.date)}</span>
              <span className="block tabular-nums text-success">Money in {dollars(shown.revenue)}</span>
              <span className="block tabular-nums text-destructive">AI cost {dollars(shown.cost)}</span>
              <span className="block font-medium tabular-nums text-ink">Profit {dollars(shown.revenue - shown.cost)}</span>
            </div>
          </>
        ) : null}
        <div className="absolute inset-0 flex">
          {days.map((item, index) => (
            <button
              key={item.date}
              type="button"
              aria-label={`${day(item.date)}: money in ${dollars(item.revenue)}, AI cost ${dollars(item.cost)}`}
              onMouseEnter={() => setHover(index)}
              onFocus={() => setHover(index)}
              className="h-full flex-1 cursor-default focus-visible:outline-none"
            />
          ))}
        </div>
      </div>
      <div className="relative mt-2 h-4" style={{ marginLeft: AXIS }}>
        {days.map((item, index) =>
          index % labelEvery === 0 ? (
            <span key={item.date} className="absolute -translate-x-1/2 whitespace-nowrap text-[11px] text-ink-soft" style={{ left: `${share(index) * 100}%` }}>
              {day(item.date)}
            </span>
          ) : null,
        )}
      </div>
    </div>
  );
}
