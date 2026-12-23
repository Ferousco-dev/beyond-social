"use client";

import { type CSSProperties, type ReactNode, useRef } from "react";

import { ArrowLeft, ArrowRight } from "@/components/icons";
import { useClientValue } from "@/lib/hooks/use-client-value";
import { STEPS } from "@/lib/marketing/landing";

import { pinProgress, pinScrollTop } from "./scroll-pin";
import { STEP_ART } from "./step-screens";

function onMove(changed: () => void): () => void {
  window.addEventListener("scroll", changed, { passive: true });
  window.addEventListener("resize", changed);
  return () => {
    window.removeEventListener("scroll", changed);
    window.removeEventListener("resize", changed);
  };
}

/**
 * Five steps that stay on screen while the page scrolls: scrolling down moves
 * the row sideways, so every step is seen before the page moves on. The arrows
 * do the same one step at a time. Each card shows the real screen for its step.
 */
export function HomeSteps(): ReactNode {
  const section = useRef<HTMLElement>(null);

  const progress = useClientValue(
    () => {
      const box = section.current?.getBoundingClientRect();
      return box ? pinProgress({ top: box.top, height: box.height, viewport: window.innerHeight }) : 0;
    },
    0,
    onMove,
  );

  const move = (direction: 1 | -1): void => {
    const box = section.current?.getBoundingClientRect();
    if (!box) return;
    const top = pinScrollTop({ pageTop: box.top + window.scrollY, height: box.height, viewport: window.innerHeight }, progress, STEPS.length, direction);
    window.scrollTo({ top, behavior: "smooth" });
  };

  return (
    <section ref={section} id="how" aria-labelledby="how-title" className="home-pin">
      <div className="home-pin-view">
        <div className="mx-auto flex w-full max-w-[1180px] items-end justify-between gap-6 px-6">
          <div>
            <span className="bs-tag">How it works</span>
            <h2 id="how-title" className="bs-title">
              From idea to posted
              <br />
              in five steps.
            </h2>
            <p className="home-pin-sub mt-4 text-[15px] leading-normal text-(--bs-ink-mute)">No camera, no editing software, no film crew. Most steps are one tap.</p>
          </div>
          <div className="flex shrink-0 gap-2.5">
            <button type="button" onClick={() => move(-1)} disabled={progress <= 0} aria-label="Previous step" className="home-arrow">
              <ArrowLeft className="size-6" strokeWidth={2.4} />
            </button>
            <button type="button" onClick={() => move(1)} disabled={progress >= 1} aria-label="Next step" className="home-arrow">
              <ArrowRight className="size-6" strokeWidth={2.4} />
            </button>
          </div>
        </div>

        <ol className="home-step-row" style={{ "--pin": progress } as CSSProperties}>
          {STEPS.map((step, index) => {
            const shot = STEP_ART[index];
            return (
              <li key={step.title} className="bs-step w-[80vw] max-w-[23.5rem] shrink-0 sm:w-[23.5rem]">
                <div className="bs-tile bs-sky" aria-hidden>
                  {shot?.art}
                </div>
                <div className="bs-step-head">
                  <span className="bs-step-n">0{index + 1}</span>
                  <span className="bs-step-effort">{step.effort}</span>
                </div>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
