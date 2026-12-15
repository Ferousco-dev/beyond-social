"use client";

import { type ReactNode, type UIEvent, useRef, useState } from "react";

import { ArrowLeft, ArrowRight } from "@/components/icons";
import { STEPS } from "@/lib/marketing/landing";

import { STEP_ART } from "./step-screens";

type Edge = "start" | "middle" | "end";

function edgeOf(row: HTMLElement): Edge {
  if (row.scrollLeft <= 4) return "start";
  if (row.scrollLeft + row.clientWidth >= row.scrollWidth - 4) return "end";
  return "middle";
}

/**
 * Five steps in a row you scroll sideways: swipe on phones, trackpad or the
 * arrow buttons on a computer. Each card shows the real screen for that step.
 */
export function HomeSteps(): ReactNode {
  const row = useRef<HTMLOListElement>(null);
  const [edge, setEdge] = useState<Edge>("start");

  const move = (direction: 1 | -1): void => {
    const list = row.current;
    if (!list) return;
    const card = list.querySelector("li");
    const step = card ? card.getBoundingClientRect().width + 16 : list.clientWidth * 0.8;
    list.scrollBy({ left: direction * step, behavior: "smooth" });
  };

  const onScroll = (event: UIEvent<HTMLOListElement>): void => setEdge(edgeOf(event.currentTarget));

  return (
    <section id="how" aria-labelledby="how-title" className="scroll-mt-20 pt-[96px] max-[560px]:pt-[72px]">
      <div className="mx-auto flex max-w-[1180px] flex-col gap-6 px-6 max-[560px]:px-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="bs-tag">How it works</span>
          <h2 id="how-title" className="bs-title">
            From idea to posted
            <br />
            in five steps.
          </h2>
          <p className="mt-4 text-[15px] leading-normal text-[#516283]">No camera, no editing software, no film crew.</p>
        </div>
        <div className="hidden shrink-0 gap-2 sm:flex">
          <button type="button" onClick={() => move(-1)} disabled={edge === "start"} aria-label="Previous step" className="home-arrow">
            <ArrowLeft className="size-5" />
          </button>
          <button type="button" onClick={() => move(1)} disabled={edge === "end"} aria-label="Next step" className="home-arrow">
            <ArrowRight className="size-5" />
          </button>
        </div>
      </div>

      <ol
        ref={row}
        onScroll={onScroll}
        className="home-step-row mt-[52px] flex snap-x snap-mandatory gap-4 max-[560px]:mt-9 overflow-x-auto pb-10 pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {STEPS.map((step, index) => {
          const shot = STEP_ART[index];
          return (
            <li key={step.title} className="bs-step w-[85vw] max-w-[23.5rem] shrink-0 snap-start sm:w-[23.5rem]">
              <div className="bs-tile bs-sky" style={{ backgroundPosition: shot?.sky }} aria-hidden>
                {shot?.art}
              </div>
              <span className="bs-step-n">0{index + 1}</span>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
