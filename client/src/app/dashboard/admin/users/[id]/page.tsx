import { ArrowLeft } from "@/components/icons";
import { type Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode } from "react";
import { z } from "zod";

import { Avatar } from "@/components/ui/avatar";
import { ADMIN_PAGE_SIZE, Pager, pageNumber, pageOffset } from "@/features/admin/components/pager";
import { AdjustCreditsForm } from "@/features/admin-console/components/adjust-credits-form";
import { adminUserDetailResponse, userLedgerResponse } from "@/lib/go-api/admin-schemas";
import { goApi } from "@/lib/go-api/client";

export const metadata: Metadata = { title: "Admin · User" };

export default async function AdminUserPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }> }): Promise<ReactNode> {
  const { id } = await params;
  const page = pageNumber((await searchParams).page);
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [accountResult, ledgerResult] = await Promise.all([
    goApi(`/api/v1/admin/users/${id}`, adminUserDetailResponse),
    goApi(`/api/v1/admin/users/${id}/credits?limit=${ADMIN_PAGE_SIZE}&offset=${pageOffset(page)}`, userLedgerResponse),
  ]);
  if (!accountResult.ok || !ledgerResult.ok) {
    const message = !accountResult.ok ? accountResult.message : !ledgerResult.ok ? ledgerResult.message : "Could not load user details.";
    return <p role="alert" className="text-sm text-destructive">{message}</p>;
  }
  const account = accountResult.data.data;
  const { balance, history, has_more: hasMore } = ledgerResult.data.data;
  const periodEnd = account.currentPeriodEnd
    ? new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(new Date(account.currentPeriodEnd))
    : "No renewal date recorded";
  const created = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(new Date(account.createdAt));

  return (
    <div>
      <Link
        href="/dashboard/admin/users"
        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline bg-paper pl-2.5 pr-3.5 text-xs font-medium text-ink transition-colors hover:bg-cloud"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        Users
      </Link>
      <div className="mt-5 flex items-center gap-3">
        <Avatar name={account.name} email={account.email} className="size-11 text-sm" />
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold tracking-tight text-ink">{account.name || account.email}</h1>
          <p className="truncate text-sm text-ink-soft">{account.email}</p>
        </div>
      </div>

      <dl className="mt-6 grid gap-x-8 rounded-xl border border-hairline bg-paper px-4 sm:grid-cols-2">
        {[
          ["Account status", account.accountStatus],
          ["Phone", account.phone || "Not provided"],
          ["Business", account.businessName || "Not provided"],
          ["Industry", account.industry || "Not provided"],
          ["Role", account.role],
          ["Plan", account.plan],
          ["Subscription", account.subscriptionStatus],
          ["Renewal / expiry", periodEnd],
          ["Member since", created],
          ["Remaining credits", `${account.creditBalance.toLocaleString("en-US")} credits`],
          ["Usage points", `${account.fiveHourPoints} in 5 hours · ${account.weeklyPoints} this week`],
        ].map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 border-b border-hairline py-2.5 text-[13px] last:border-b-0 sm:odd:pr-4">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="text-right font-medium text-ink first-letter:uppercase">{value}</dd>
          </div>
        ))}
      </dl>

      <h2 className="mt-8 text-sm font-semibold text-ink">Credit balance: {balance.toLocaleString("en-US")}</h2>

      <section className="mt-8">
        <h2 className="text-sm font-semibold text-ink">Add or take back credits</h2>
        <AdjustCreditsForm userId={id} />
      </section>

      <section className="mt-8">
        <h2 className="text-sm font-semibold text-ink">History</h2>
        {history.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">{page > 1 ? "No more entries." : "Nothing yet."}</p>
        ) : (
          <ul className="mt-2 divide-y divide-hairline rounded-xl border border-hairline bg-paper">
            {history.map((row, index) => (
              <li key={`${row.createdAt}-${index}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="min-w-0">
                  <span className="block capitalize text-ink">{row.kind}</span>
                  <span className="block truncate text-xs text-ink-soft">{row.reason}</span>
                </span>
                <span className="tabular-nums text-ink">
                  {row.amount > 0 ? "+" : ""}
                  {row.amount}
                  <span className="ml-2 text-xs text-ink-soft">{row.balanceAfter}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <Pager path={`/dashboard/admin/users/${id}`} page={page} hasMore={hasMore === true} />
      </section>
    </div>
  );
}
