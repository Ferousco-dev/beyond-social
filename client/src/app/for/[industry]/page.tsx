import { type Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode } from "react";

import { ArrowRight } from "@/components/icons";
import { ClosingPanel } from "@/components/landing/closing-panel";
import { PHOTO } from "@/components/landing/home/frames";
import { LandingFaq } from "@/components/landing/landing-faq";
import { LandingHeader } from "@/components/landing/landing-header";
import { JsonLd } from "@/components/seo/json-ld";
import { env } from "@/lib/env";
import { INDUSTRIES, industryBySlug, industryPath } from "@/lib/marketing/industries";
import { industryStructuredData, pageMetadata } from "@/lib/seo/site";

interface Props {
  readonly params: Promise<{ readonly industry: string }>;
}

export const dynamicParams = false;

export function generateStaticParams(): { industry: string }[] {
  return INDUSTRIES.map(({ slug }) => ({ industry: slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { industry } = await params;
  return industryBySlug(industry) ? pageMetadata(industryPath(industry)) : {};
}

/** What Beyond Social does for one kind of business, in the words that business searches with. */
export default async function IndustryPage({ params }: Props): Promise<ReactNode> {
  const industry = industryBySlug((await params).industry);
  if (!industry) notFound();

  return (
    <div className="bs-themed min-h-dvh overflow-x-clip bg-canvas text-ink">
      <JsonLd data={industryStructuredData(env.NEXT_PUBLIC_APP_URL, industry)} />
      <LandingHeader over="sky" />
      <main id="main">
        <section className="relative isolate overflow-hidden px-6 pb-20 pt-32 sm:pb-28 sm:pt-44">
          <div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,#011a57_0%,#0a3aa8_60%,#1d5fe0_100%)]" aria-hidden />
          <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
            <p className="text-[15px] font-semibold text-white/80">{industry.name}</p>
            <h1 className="mt-4 max-w-[18ch] text-balance text-[2.4rem] font-bold leading-[1.04] tracking-[-0.045em] text-white sm:text-6xl">{industry.title}</h1>
            <p className="mt-6 max-w-[34em] text-pretty text-[16.5px] font-medium leading-relaxed text-white/80 sm:text-lg">{industry.lede}</p>
            <div className="home-btn-row mt-9">
              <Link href="/signup" className="home-btn-white">
                Start free <ArrowRight className="size-4" strokeWidth={2.2} />
              </Link>
              <Link href="/pricing" className="home-btn-glass">
                See pricing
              </Link>
            </div>
          </div>
        </section>

        <section aria-labelledby="videos-title" className="bs-section">
          <h2 id="videos-title" className="bs-title">{industry.videosTitle}</h2>
          <ul className="mt-10 grid gap-8 sm:grid-cols-3 sm:gap-5">
            {industry.videos.map((video) => (
              <li key={video.title}>
                <span className="relative block aspect-[4/5] overflow-hidden rounded-[24px] bg-cloud">
                  <Image src={PHOTO[video.photo]} alt={video.alt} fill sizes="(min-width: 640px) 360px, 100vw" className="object-cover" />
                </span>
                <h3 className="mt-5 text-lg font-bold tracking-[-0.02em] text-(--bs-title)">{video.title}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-(--bs-ink-mute)">{video.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="needs-title" className="bs-section">
          <div className="grid gap-12 lg:grid-cols-2 lg:gap-20">
            <div>
              <h2 id="needs-title" className="bs-title">What you need.</h2>
              <dl className="mt-8 divide-y divide-hairline">
                {industry.needs.map((need) => (
                  <div key={need.title} className="py-5">
                    <dt className="font-bold text-(--bs-title)">{need.title}</dt>
                    <dd className="mt-1 text-[15px] leading-relaxed text-(--bs-ink-mute)">{need.text}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div>
              <h2 className="bs-title">What you type.</h2>
              <ul className="mt-8 flex flex-col items-start gap-3">
                {industry.prompts.map((prompt) => (
                  <li key={prompt} className="home-card px-5 py-4 text-[15.5px] font-medium text-(--bs-title)">
                    {prompt}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <LandingFaq items={industry.faq} />
      </main>
      <ClosingPanel />
    </div>
  );
}
