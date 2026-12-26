"use client";

import { use, useState, type ReactNode } from "react";

import { Spinner } from "@/components/ui/spinner";
import { type LibraryAsset } from "@/features/asset-library/types";
import { creditsChanged } from "@/features/billing/live-balance";

import { starterIdeas, weekIdeas, type BoxIdea } from "../ideas";
import { lengthLabel } from "../week-plan";
import { planWeek, type WeekPlan } from "../week-plan-actions";
import { IdeaScene } from "./idea-scene";

/** Three ideas under the box: this week's when they are written, or ones for the picked asset. */
export function WeekIdeas({ plan: reading, name, places, face, onUse }: { plan: Promise<WeekPlan | null> | null; name: string; places: readonly LibraryAsset[]; face: LibraryAsset | undefined; onUse: (idea: BoxIdea) => void }): ReactNode {
  const initial = reading === null ? null : use(reading);
  const [written, setWritten] = useState<WeekPlan | null>(null);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const plan = written ?? initial;
  const planned = plan !== null && plan.ideas.length > 0;
  const ideas = planned ? weekIdeas(plan, new Date()) : starterIdeas(name, places.map((place) => place.label));

  async function write(): Promise<void> {
    setWorking(true);
    setProblem(null);
    try {
      const result = await planWeek();
      if (result.ok) setWritten(result.plan);
      else setProblem(result.message);
    } catch {
      setProblem("Your week could not be planned. Try again.");
    } finally {
      setWorking(false);
      creditsChanged();
    }
  }

  return (
    <section aria-labelledby="ideas-heading" className="mt-8">
      <div className="flex min-h-6 items-center justify-between gap-3 text-sm text-ink-soft">
        <h2 id="ideas-heading">{planned ? "Ideas for this week" : "Ideas"}</h2>
        {reading !== null && !planned && plan?.basis.locked !== true ? (
          <button type="button" onClick={() => void write()} disabled={working} className="inline-flex cursor-pointer items-center gap-1.5 hover:text-ink disabled:cursor-default">
            {working ? <Spinner className="size-3.5" /> : null}
            {working ? "Planning" : "Plan my week"}
          </button>
        ) : null}
      </div>
      <ul className="mt-3 grid gap-3 sm:grid-cols-3">
        {ideas.map((idea) => (
          <li key={idea.title}>
            <button
              type="button"
              onClick={() => onUse(idea)}
              aria-label={`${idea.title}, ${lengthLabel(idea.seconds)}`}
              className="flex size-full cursor-pointer flex-col rounded-2xl border border-hairline text-left transition-colors hover:bg-cloud focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <IdeaScene scene={idea.scene} places={places} face={face} />
              <span className="flex w-full items-baseline justify-between gap-3 px-4 py-3.5">
                <span className="text-sm font-semibold text-ink">{idea.title}</span>
                <span className="shrink-0 text-xs text-ink-soft">
                  {idea.today ? <span className="font-semibold text-primary">Today · </span> : null}
                  {lengthLabel(idea.seconds)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {problem ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {problem}
        </p>
      ) : null}
    </section>
  );
}
