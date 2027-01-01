import { type Metadata } from "next";
import { type ReactNode } from "react";

import { pageMetadata } from "@/lib/seo/site";

import { ClosingPanel } from "@/components/landing/closing-panel";
import { LandingFaq } from "@/components/landing/landing-faq";
import { LandingHeader } from "@/components/landing/landing-header";
import { LandingPricing } from "@/components/landing/landing-pricing";

export const metadata: Metadata = pageMetadata("/pricing");

/**
 * Standalone pricing page.
 */
export default function PricingPage(): ReactNode {
  return (
    <div className="bs-themed min-h-dvh overflow-x-clip bg-canvas text-ink">
      <LandingHeader />
      <main id="main">
        {/* Offset for the fixed header, which the landing page gets from its hero. */}
        <div className="pt-24 sm:pt-28">
          <LandingPricing title="h1" />
        </div>
        <LandingFaq />
      </main>
      <ClosingPanel />
    </div>
  );
}
