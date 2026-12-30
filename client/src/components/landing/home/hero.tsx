import Link from "next/link";
import { type ReactNode } from "react";

import { ArrowRight, PlayCircle } from "@/components/icons";
import { HERO } from "@/lib/marketing/landing";

import { AudienceStrip } from "./audience-strip";
import { HeroShowcase } from "./showcase";

/**
 * The hero: a studio sky in the logo's navy, the line, and a tour of the whole
 * product in a browser window: idea, create, edit, post and results, so the
 * first screen shows the platform and not only the editor.
 */
export function HomeHero(): ReactNode {
  return (
    <section className="relative isolate overflow-hidden px-6 pt-32 sm:pt-40">
      <div className="home-sky" aria-hidden>
        <div className="home-stars" />
      </div>

      <div className="mx-auto flex max-w-3xl flex-col items-center text-center">

        <h1 className="max-w-[16ch] text-balance text-[2.6rem] font-bold leading-[1.02] tracking-[-0.045em] text-white sm:text-6xl lg:text-[4.4rem]">
          {HERO.title}
        </h1>
        <p className="mt-6 max-w-[34em] text-pretty text-[16.5px] font-medium leading-relaxed text-white/80 sm:text-lg">
          {HERO.lede}
        </p>

        <div className="home-btn-row mt-9">
          <Link href="/signup" className="home-btn-white">
            Start free <ArrowRight className="size-4" strokeWidth={2.2} />
          </Link>
          <a href="#how" className="home-btn-glass">
            <PlayCircle className="size-[18px] max-[420px]:hidden" /> See how it works
          </a>
        </div>
        <p className="mt-5 text-[13px] font-medium text-white/65">{HERO.note}</p>
      </div>

      <AudienceStrip />

      <HeroShowcase />
    </section>
  );
}
