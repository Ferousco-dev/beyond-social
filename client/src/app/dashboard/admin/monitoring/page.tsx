import { AlertTriangle, CircleCheck } from "@/components/icons";
import { type Metadata, type Route } from "next";
import Link from "next/link";
import { type ReactNode } from "react";
import { z } from "zod";

import { AdminHeader, Panel } from "@/features/admin/components/admin-ui";
import { MonitoringChecks, type ServiceStatus } from "@/features/admin-console/components/monitoring-checks";
import { ResolveAlertButton } from "@/features/admin-console/components/resolve-alert-button";
import { REASONS, needsAttention, reasonCounts, reasonFor, wasCharged, whatFailed } from "@/features/admin-console/monitoring-explain";
import { alertsResponse, monitoringSnapshotResponse } from "@/lib/go-api/admin-schemas";
import { goApi } from "@/lib/go-api/client";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Admin · Monitoring" };

const apiHealthResponse = z.object({ status: z.literal("ok") });
const apiReadyResponse = z.object({
  status: z.enum(["ready", "unavailable"]),
  version: z.string(),
  checks: z.object({ database: z.enum(["ok", "unavailable"]) }),
});

function formatBytes(value: number): string {
  if (value < 1024) return `${value} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let size = value / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toLocaleString("en-US", { maximumFractionDigits: 0 })} ${units[unit]}`;
}

function when(value: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

const PROVIDER_NAMES: Readonly<Record<string, string>> = { kie: "The video AI", apify: "The trend search", gemini: "The writing AI", resend: "Email", stripe: "Payments" };

function Figure({ label, value, bad = false }: { readonly label: string; readonly value: number; readonly bad?: boolean }): ReactNode {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-2.5">
      <span className="text-[13px] text-ink">{label}</span>
      <span className={cn("text-sm font-medium tabular-nums", bad && value > 0 ? "text-destructive" : "text-ink")}>{value.toLocaleString("en-US")}</span>
    </div>
  );
}

export default async function AdminMonitoringPage(): Promise<ReactNode> {
  const [alerts, snapshot, apiHealth, apiReady] = await Promise.all([
    goApi("/api/v1/admin/alerts?open=true", alertsResponse),
    goApi("/api/v1/admin/monitoring", monitoringSnapshotResponse),
    goApi("/health", apiHealthResponse, { anonymous: true }),
    goApi("/ready", apiReadyResponse, { anonymous: true }),
  ]);

  const databaseOk = apiReady.ok ? apiReady.data.checks.database === "ok" : null;
  const server: ServiceStatus[] = [
    { name: "Making videos and saving work", ok: apiHealth.ok, label: apiHealth.ok ? "Working" : "Not working" },
    { name: "Stored data", ok: databaseOk, label: databaseOk === null ? "Unknown" : databaseOk ? "Working" : "Not working" },
  ];
  const data = snapshot.ok ? snapshot.data.data : null;
  const problems = needsAttention({
    servicesDown: server.filter((service) => service.ok === false).map((service) => service.name),
    openAlerts: alerts.ok ? alerts.data.data.length : 0,
    failures: data?.recentFailures ?? [],
    oldestWaitingAt: data?.jobs.oldestQueuedAt ?? null,
    postsFailedToday: data?.posts.failedDay ?? 0,
    now: new Date(),
  });

  return (
    <div className="space-y-6">
      <AdminHeader title="Monitoring" subtitle="Is everything working right now?" />

      {problems.length === 0 ? (
        <section className="flex items-center gap-3 rounded-xl border border-success/30 bg-success/5 px-4 py-4">
          <CircleCheck className="size-5 text-success" aria-hidden />
          <p className="text-base font-semibold text-ink">Everything is working</p>
        </section>
      ) : (
        <section role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-4">
          <p className="flex items-center gap-3 text-base font-semibold text-ink">
            <AlertTriangle className="size-5 text-destructive" aria-hidden />
            {problems.length === 1 ? "1 thing needs attention" : `${problems.length} things need attention`}
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-12 text-sm text-ink">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </section>
      )}

      <MonitoringChecks server={server} />

      {data ? (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Videos">
              <div className="divide-y divide-hairline">
                <Figure label="Being made now" value={data.jobs.running + data.jobs.queued} />
                <Figure label="Finished today" value={data.jobs.completedDay} />
                <Figure label="Failed today" value={data.jobs.failedDay} bad />
              </div>
              <p className="border-t border-hairline px-4 py-2 text-xs text-ink-soft">
                Since launch: {data.jobs.completed.toLocaleString("en-US")} finished, {data.jobs.failed.toLocaleString("en-US")} failed
              </p>
            </Panel>
            <Panel title="Posts">
              <div className="divide-y divide-hairline">
                <Figure label="Waiting to go out" value={data.posts.preparing + data.posts.scheduled + data.posts.publishing} />
                <Figure label="Posted today" value={data.posts.publishedDay} />
                <Figure label="Failed today" value={data.posts.failedDay} bad />
              </div>
              <p className="border-t border-hairline px-4 py-2 text-xs text-ink-soft">
                Since launch: {data.posts.published.toLocaleString("en-US")} posted, {data.posts.failed.toLocaleString("en-US")} failed
              </p>
            </Panel>
          </div>

          <Panel title={`Why things failed, last ${data.recentFailureDays} days`}>
            {data.recentFailures.length === 0 ? (
              <p className="px-4 py-5 text-center text-sm text-ink-soft">Nothing failed.</p>
            ) : (
              <>
                <ul className="divide-y divide-hairline">
                  {reasonCounts(data.recentFailures).map(({ reason, count }) => (
                    <li key={reason} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <span className="text-[13px] text-ink">{REASONS[reason].label}</span>
                      <span className="flex items-center gap-2">
                        {REASONS[reason].problem ? null : <span className="rounded-full bg-cloud px-2 py-0.5 text-[11px] text-ink-soft">Not a problem</span>}
                        <span className="text-sm font-medium tabular-nums text-ink">{count}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                <h3 className="border-t border-hairline px-4 pb-1 pt-3 text-xs font-medium text-ink-soft">Latest</h3>
                <ul className="divide-y divide-hairline">
                  {data.recentFailures.map((failure, index) => (
                    <li key={`${failure.source}-${failure.name}-${failure.at}-${index}`} className="px-4 py-2.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-[13px] text-ink">
                          <span className="font-medium">{whatFailed(failure)}</span> · {REASONS[reasonFor(failure)].label}
                          {wasCharged(failure) === false ? <span className="text-ink-soft"> · not charged</span> : null}
                        </span>
                        <time className="text-xs text-ink-soft" dateTime={failure.at}>
                          {when(failure.at)}
                        </time>
                      </div>
                      {failure.message ? (
                        <details className="mt-0.5 text-xs text-ink-soft">
                          <summary className="cursor-pointer">Details</summary>
                          <p className="mt-1 break-words">{failure.message}</p>
                        </details>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Panel>

          <Panel>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-[13px] text-ink">Files stored</span>
              <span className="text-sm tabular-nums text-ink">
                {data.storage.mediaObjects.toLocaleString("en-US")} files · {formatBytes(data.storage.mediaBytes)}
              </span>
            </div>
          </Panel>
        </>
      ) : (
        <p role="alert" className="text-sm text-destructive">
          {snapshot.ok ? "" : snapshot.message}
        </p>
      )}

      <Panel
        title="Warnings from AI services"
        action={
          <Link href={"/dashboard/admin/alerts" as Route} className="text-xs font-medium text-primary hover:underline">
            All warnings
          </Link>
        }
      >
        {!alerts.ok ? (
          <p role="alert" className="px-4 py-4 text-sm text-destructive">
            {alerts.message}
          </p>
        ) : alerts.data.data.length === 0 ? (
          <p className="px-4 py-5 text-center text-sm text-ink-soft">None.</p>
        ) : (
          <ul className="divide-y divide-hairline">
            {alerts.data.data.map((alert) => (
              <li key={alert.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-ink">
                    {PROVIDER_NAMES[alert.provider] ?? alert.provider} {alert.kind === "quota" ? "is running out of credit. Top it up." : "refused our key. Check Provider keys."}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    Happened {alert.count} {alert.count === 1 ? "time" : "times"}
                  </p>
                </div>
                <ResolveAlertButton id={alert.id} />
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
