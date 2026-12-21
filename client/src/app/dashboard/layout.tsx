import { type ReactNode } from "react";

import { ConnectionBanner } from "@/components/connection-banner";
import { ServiceBanner } from "@/components/service-banner";
import { PaymentBanner } from "@/features/billing/payment-banner";
import { UsageBanner } from "@/features/billing/usage-banner";
import { DashboardShell } from "@/features/dashboard/components/dashboard-shell";
import { getCurrentUser } from "@/lib/dashboard/current-user";
import { getSidebarProjects } from "@/lib/dashboard/conversations";

/**
 * The signed-in frame around every dashboard page.
 *
 * The shell loads the active user's plan and credit balance from the Go API.
 */
export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  // Started now but not awaited: the sidebar list streams in after the page.
  const projects = getSidebarProjects();
  const user = await getCurrentUser();
  const summary =
    user.credits === null ? null : { balance: user.credits, plan: user.plan };

  return (
    <DashboardShell user={user} credits={summary} projects={projects}>
      <ServiceBanner />
      <ConnectionBanner />
      <PaymentBanner failing={user.paymentFailing === true} />
      <UsageBanner credits={summary} />
      {children}
    </DashboardShell>
  );
}
