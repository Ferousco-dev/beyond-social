import { type Metadata } from "next";
import { type ReactNode } from "react";

import { ClosingPanel } from "@/components/landing/closing-panel";
import { HomeFeatures } from "@/components/landing/home/features";
import { HomeHero } from "@/components/landing/home/hero";
import { HomeSteps } from "@/components/landing/home/steps";
import { HomeWhy } from "@/components/landing/home/why";
import { LandingFaq } from "@/components/landing/landing-faq";
import { LandingHeader } from "@/components/landing/landing-header";
import { LandingPricing } from "@/components/landing/landing-pricing";
import { LatestArticles } from "@/components/landing/latest-articles";
import { JsonLd } from "@/components/seo/json-ld";
import { env } from "@/lib/env";
import { LANDING_FAQ } from "@/lib/marketing/landing";
import { homeStructuredData, SITE_DESCRIPTION, SITE_TITLE } from "@/lib/seo/site";

export const metadata: Metadata = {
  title: { absolute: SITE_TITLE },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
};

/** The homepage, laid out after Lumo's: sky hero, why, steps, features, pricing, FAQ, call to action. */
export default function HomePage(): ReactNode {
  return (
    <div className="light-surface min-h-dvh overflow-x-hidden bg-canvas text-ink">
      <JsonLd data={homeStructuredData(env.NEXT_PUBLIC_APP_URL, LANDING_FAQ)} />
      <LandingHeader over="sky" />
      <main id="main">
        <HomeHero />
        <HomeWhy />
        <HomeSteps />
        <HomeFeatures />
        <LandingPricing />
        <LandingFaq />
        <LatestArticles />
      </main>
      <ClosingPanel />
    </div>
  );
}
