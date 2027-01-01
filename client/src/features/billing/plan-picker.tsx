"use client";

import { Check } from "@/components/icons";
import { type Route } from "next";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { type PaidPlan } from "@/lib/go-api/schemas";

import { formatPrice } from "./format";
import { planBlurb, SAMPLE_SECONDS, videosFor } from "./plan-compare";
import { RollingNumber } from "./rolling-number";

type Interval = "month" | "year";

const POPULAR = "creator";

function perMonth(plan: PaidPlan, interval: Interval): number {
  return interval === "year" ? Math.round(plan.year_cents / 12) : plan.month_cents;
}

function Feature({ children }: { children: ReactNode }): ReactNode {
  return (
    <li className="bs-pr-item">
      <span className="bs-pr-check">
        <Check className="size-3" strokeWidth={2.8} aria-hidden />
      </span>
      <span>{children}</span>
    </li>
  );
}

/**
 * The paid plans with a monthly or yearly switch. Each plan is paid by card,
 * which renews by itself, or by PayNow, which pays for one period at a time.
 */
export function PlanPicker({ plans, free, secondCredits = 0 }: { plans: readonly PaidPlan[]; free: ReactNode; secondCredits?: number }): ReactNode {
  const [interval, setPeriod] = useState<Interval>("month");

  return (
    <>
      <div role="radiogroup" aria-label="How often to pay" className="bs-pr-switch">
        {(["month", "year"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={interval === value}
            onClick={() => setPeriod(value)}
            className={interval === value ? "on" : undefined}
          >
            {value === "month" ? "Monthly" : "Yearly"}
          </button>
        ))}
      </div>

      <div className="bs-pr-grid four">
        {free}
        {plans.map((plan) => {
          const credits = interval === "year" ? plan.credits_per_month * 12 : plan.credits_per_month;
          const videos = videosFor(plan.credits_per_month, secondCredits);
          const blurb = planBlurb(plan.id);
          return (
            <article key={plan.id} className={plan.id === POPULAR ? "bs-pr-card main" : "bs-pr-card"}>
              <div className="bs-pr-head">
                <h3 className="bs-pr-name">{plan.name}</h3>
                {plan.id === POPULAR ? <span className="bs-pr-pill live">Most popular</span> : null}
              </div>
              <div className="bs-pr-price">
                <RollingNumber className="bs-pr-amount" value={formatPrice(perMonth(plan, interval), plan.currency)} />
                <span className="bs-pr-period">/ month</span>
              </div>
              <p className="bs-pr-line">
                {interval === "year" ? `${formatPrice(plan.year_cents, plan.currency)} a year` : "Billed monthly"}
              </p>
              {blurb ? <p className="bs-pr-for">{blurb}</p> : null}
              <ul className="bs-pr-list">
                <Feature>{plan.credits_per_month.toLocaleString("en-US")} credits a month</Feature>
                {videos === null ? null : (
                  <Feature>
                    About {videos.toLocaleString("en-US")} {videos === 1 ? "video" : "videos"} of {SAMPLE_SECONDS} seconds a month
                  </Feature>
                )}
                {interval === "year" ? <Feature>All {credits.toLocaleString("en-US")} credits up front</Feature> : null}
                <Feature>No daily limit on trending searches</Feature>
                <Feature>Credits never expire</Feature>
                <Feature>Top up any time</Feature>
                <Feature>Card or PayNow</Feature>
              </ul>
              <Link href={`/dashboard/settings/billing/checkout/${plan.id}/${interval}` as Route} className={plan.id === POPULAR ? "home-btn-brand bs-pr-btn" : "bs-btn-outline bs-pr-btn"}>
                Get {plan.name}
              </Link>
            </article>
          );
        })}
      </div>
    </>
  );
}
