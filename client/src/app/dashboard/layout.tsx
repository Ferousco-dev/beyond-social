import { redirect } from "next/navigation";
import { type ReactNode } from "react";

import { ConnectionBanner } from "@/components/connection-banner";
import { WhatsAppButton } from "@/components/landing/whatsapp-button";
import { ServiceBanner } from "@/components/service-banner";
import { EmailCodeBanner } from "@/features/auth/components/email-code-banner";
import { LongVoiceProvider } from "@/features/asset-library/long-voice";
import { PaymentBanner } from "@/features/billing/payment-banner";
import { UsageBanner } from "@/features/billing/usage-banner";
import { DashboardShell } from "@/features/dashboard/components/dashboard-shell";
import { SetupGate } from "@/features/onboarding/components/setup-gate";
import { IndustryProvider } from "@/features/industry/industry-context";
import { BrowserOwner } from "@/lib/browser/browser-owner";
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
  if (!user.setupDone && !user.isAdmin) redirect("/onboarding");
  const summary =
    user.credits === null ? null : { balance: user.credits, plan: user.plan };

  return (
    <LongVoiceProvider on={user.longVoice === true}>
      <BrowserOwner userId={user.id} />
      {user.setupDone ? null : <SetupGate />}
      <DashboardShell user={user} credits={summary} projects={projects}>
        <ServiceBanner>
          <EmailCodeBanner email={user.email} verified={user.emailVerified} overHeader />
        </ServiceBanner>
        <ConnectionBanner />
        <PaymentBanner failing={user.paymentFailing === true} />
        {user.emailVerified ? <UsageBanner credits={summary} /> : null}
        <IndustryProvider initial={user.industry}>{children}</IndustryProvider>
      </DashboardShell>
      <WhatsAppButton className="z-30" />
    </LongVoiceProvider>
  );
}
