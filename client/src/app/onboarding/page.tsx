import { type Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { type ReactNode } from "react";

import { Logo } from "@/components/brand/logo";
import { FormStatus } from "@/features/auth/components/form-status";
import { signOutToHomeAction } from "@/features/auth/actions";
import { finishSetup, getSetup } from "@/features/onboarding/actions";
import { LongVoiceProvider } from "@/features/asset-library/long-voice";
import { needsAccount } from "@/features/onboarding/setup";
import { SetupFlow } from "@/features/onboarding/components/setup-flow";
import { getCurrentUser } from "@/lib/dashboard/current-user";

import "@/features/auth/auth.css";

export const metadata: Metadata = { title: "Your details", robots: { index: false, follow: false } };

export default async function OnboardingPage(): Promise<ReactNode> {
  const [user, result] = await Promise.all([getCurrentUser(), getSetup()]);
  if (result.ok && !result.setup.done && !needsAccount(result.setup.missing)) {
    const finished = await finishSetup();
    if (finished.ok) redirect("/dashboard");
  }

  return (
    <div className="bs-auth light-surface">
      <header className="bs-auth-top">
        <span className="inline-flex items-center text-[#0a1a38]">
          <Logo />
        </span>
        <div className="flex items-center gap-1">
          {user.isAdmin ? (
            <Link href="/dashboard/admin" className="btn btn-ghost btn-md bs-quiet">
              Admin
            </Link>
          ) : null}
          <form action={signOutToHomeAction} className="!mt-0">
            <button type="submit" className="btn btn-ghost btn-md bs-quiet">
              Log out
            </button>
          </form>
        </div>
      </header>
      <main id="main" className="bs-auth-main">
        <div className="bs-auth-column bs-setup">
          {result.ok ? (
            <LongVoiceProvider on={user.longVoice === true}>
              <SetupFlow initial={result.setup} />
            </LongVoiceProvider>
          ) : (
            <>
              <FormStatus status="error" message={result.message} />
              <Link href="/onboarding" className="bs-setup-next mt-5">
                Try again
              </Link>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
