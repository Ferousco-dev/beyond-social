import { type Metadata } from "next";
import { type ReactNode } from "react";

import { ClosingPanel } from "@/components/landing/closing-panel";
import { FeatureBento } from "@/components/landing/feature-bento";
import { HowItWorks } from "@/components/landing/how-it-works";
import { LandingFaq } from "@/components/landing/landing-faq";
import { LandingHeader } from "@/components/landing/landing-header";
import { LandingHero } from "@/components/landing/landing-hero";
import { LandingPricing } from "@/components/landing/landing-pricing";
import { LatestArticles } from "@/components/landing/latest-articles";
import { SafariEditor } from "@/components/landing/safari-editor";
import { Testimonials } from "@/components/landing/testimonials";
import { Showcase } from "@/components/landing/showcase";
import { JsonLd } from "@/components/seo/json-ld";
import { env } from "@/lib/env";
import { LANDING_FAQ } from "@/lib/marketing/landing";
import { homeStructuredData, SITE_DESCRIPTION, SITE_TITLE } from "@/lib/seo/site";

export const metadata: Metadata = {
  title: { absolute: SITE_TITLE },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
};

/** The homepage as it was before 26 Nov 2026, with the editor demo under the hero. */
export default function HomePage(): ReactNode {
  return (
    <div className="landing-type light-surface min-h-dvh overflow-x-hidden bg-canvas text-ink">
      <JsonLd data={homeStructuredData(env.NEXT_PUBLIC_APP_URL, LANDING_FAQ)} />
      <LandingHeader />
      <main id="main">
        <LandingHero />
        <section aria-label="The Beyond Social editor" className="-mt-40 sm:-mt-56">
          <SafariEditor />
        </section>
        <FeatureBento />
        <HowItWorks />
        <Showcase />
        <LandingPricing />
        <Testimonials />
        <LandingFaq />
        <LatestArticles />
      </main>
      <ClosingPanel />
    </div>
  );
}
