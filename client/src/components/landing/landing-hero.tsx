import { Play, Lightbulb } from "lucide-react";
import Link from "next/link";
import { type ReactNode } from "react";

import { PLATFORMS } from "@/lib/marketing/site";

import { HeroGrid, HeroOrbit } from "./hero-orbit";

/**
 * The hero.
 *
 * One idea, stated once, over a horizon that suggests scale without saying
 * anything. Everything is centred and stacked so the eye runs straight down the
 * middle: badge, claim, explanation, action. Nothing competes.
 *
 * The stack the product runs on orbits the horizon rather than sitting in a
 * marquee below it. A row of logos is a list of vendors; the same marks on the
 * arc read as the system the product sits inside.
 */
export function LandingHero(): ReactNode {
  return (
    <section className="relative isolate overflow-hidden pb-56 pt-32 sm:pb-72 sm:pt-40">
      <HeroGrid />
      <HeroOrbit />

      <div className="relative mx-auto w-full max-w-5xl px-5 sm:px-6">
        <div className="text-center">
          <span className="inline-flex items-center gap-2.5 rounded-full border border-hairline bg-paper py-1.5 pl-1.5 pr-4 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold tracking-wide text-primary-foreground">
              <Lightbulb className="size-3" aria-hidden />
              NEW
            </span>
            <span className="text-ink-soft">For small businesses and creators</span>
          </span>
          <h1 className="mx-auto mt-8 max-w-4xl text-balance bg-gradient-to-b from-ink via-ink to-[color-mix(in_srgb,var(--ink)_55%,transparent)] bg-clip-text text-[2.6rem] font-semibold leading-[1.02] tracking-[-0.035em] text-transparent sm:text-6xl lg:text-[4.75rem]">
            Turn one idea into TikTok and Instagram videos
          </h1>

          <p className="mx-auto mt-7 max-w-2xl text-pretty text-base leading-relaxed text-ink-soft sm:text-lg">
            Tell us about your product or idea in a sentence. We write the script, make the video with
            captions, and post it to TikTok, Instagram and YouTube when your followers are online.
          </p>

          <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/signup"
              className="inline-flex h-12 w-full items-center justify-center rounded-full bg-primary px-8 text-sm font-medium text-primary-foreground transition-[filter,transform] duration-150 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:scale-[0.99] motion-reduce:transition-none motion-reduce:active:scale-100 sm:w-auto"
            >
              Start creating free
            </Link>
            <a
              href="#ai-workflow"
              className="inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-full border border-hairline bg-paper px-8 text-sm font-medium text-ink transition-colors hover:bg-cloud focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:w-auto"
            >
              <Play className="size-3.5 fill-current" aria-hidden />
              See how it works
            </a>
          </div>

          <p className="mt-6 text-xs text-ink-soft">
            No card required. Publishes to {PLATFORMS.join(", ")}.
          </p>
        </div>
      </div>
      <p className="sr-only">
        Built with Supabase, Next.js and Vercel.
      </p>
    </section>
  );
}
