import { redirect } from "next/navigation";
import { type ReactNode } from "react";

import { ConnectionBanner } from "@/components/connection-banner";
import { ServiceBanner } from "@/components/service-banner";
import { EmailCodeBanner } from "@/features/auth/components/email-code-banner";
import { BrowserOwner } from "@/lib/browser/browser-owner";
import { getCurrentUser } from "@/lib/dashboard/current-user";

export default async function EditorLayout({ children }: { children: ReactNode }): Promise<ReactNode> {
  const user = await getCurrentUser();
  if (!user.setupDone) redirect("/onboarding");
  return (
    <>
      <BrowserOwner userId={user.id} />
      <ServiceBanner>
        <EmailCodeBanner email={user.email} verified={user.emailVerified} />
      </ServiceBanner>
      <ConnectionBanner />
      {children}
    </>
  );
}
