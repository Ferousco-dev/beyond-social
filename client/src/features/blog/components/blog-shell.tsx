import { type ReactNode } from "react";

import { ClosingPanel } from "@/components/landing/closing-panel";
import { LandingHeader } from "@/components/landing/landing-header";

/**
 * The blog's frame, after Lumo's: the homepage's navy sky with soft clouds at
 * the top, the page on a light surface, and the shared footer.
 */
export function BlogShell({ hero, children }: { readonly hero: ReactNode; readonly children: ReactNode }): ReactNode {
  return (
    <div className="light-surface min-h-dvh overflow-x-hidden bg-canvas text-ink">
      <LandingHeader over="sky" />
      <main id="main">
        <section className="relative isolate overflow-hidden px-5 pb-28 pt-32 sm:pb-36 sm:pt-40">
          <div className="blog-sky" aria-hidden>
            <div className="home-stars" />
            <div className="blog-sky-clouds" />
          </div>
          <div className="mx-auto flex max-w-3xl flex-col items-center text-center">{hero}</div>
        </section>
        {children}
      </main>
      <ClosingPanel />
    </div>
  );
}
