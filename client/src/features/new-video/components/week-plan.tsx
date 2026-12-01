"use client";

import { CalendarDays, Lightbulb } from "lucide-react";
import { type Route } from "next";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { creditsChanged } from "@/features/billing/live-balance";
import { clearDraft } from "@/features/generate-form/draft";

import { planWeek, type WeekPlan } from "../week-plan-actions";
import { OWN_IDEA_KEY, type OwnIdea } from "./own-idea-panel";

/**
 * Five ideas for this week, written by our AI from what the person told us
 * about their business. "Make this" opens the idea the same way "Start with
 * my own idea" does, so the next step is the usual form.
 */
export function WeekPlanCard({ initial }: { readonly initial: WeekPlan | null }) {
  const router = useRouter();
  const [plan, setPlan] = useState(initial);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function ask(): Promise<void> {
    setWorking(true);
    setProblem(null);
    try {
      const result = await planWeek();
      if (result.ok) setPlan(result.plan);
      else setProblem(result.message);
    } catch {
      setProblem("Our AI could not plan your week. Try again.");
    } finally {
      setWorking(false);
      creditsChanged();
    }
  }

  function make(idea: WeekPlan["ideas"][number]): void {
    try {
      clearDraft();
      window.sessionStorage.removeItem("bs:generate-draft");
      window.sessionStorage.removeItem("bs:approved-script");
      window.sessionStorage.removeItem("bs:quick-start");
      const own: OwnIdea = { title: idea.title, objective: idea.idea, attachments: [] };
      window.sessionStorage.setItem(OWN_IDEA_KEY, JSON.stringify(own));
      router.push("/dashboard/videos/new" as Route);
    } catch {
      setProblem("This browser could not save the idea. Check its storage settings and try again.");
    }
  }

  return (
    <section aria-labelledby="week-plan-title" className="mt-6 rounded-2xl border border-hairline bg-paper p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="week-plan-title" className="flex items-center gap-2 text-sm font-semibold text-ink">
          <CalendarDays className="size-4 text-primary" aria-hidden /> Your week
        </h2>
        {plan ? null : (
          <button type="button" onClick={() => void ask()} disabled={working} className="btn btn-primary btn-md">
            <Lightbulb className="size-4" aria-hidden />
            {working ? "Planning your week…" : "Plan my week"}
          </button>
        )}
      </div>
      {plan ? (
        <ul className="mt-3 flex flex-col divide-y divide-hairline">
          {plan.ideas.map((idea, index) => (
            <li key={index} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink-soft">{idea.day}</p>
                <p className="text-sm font-medium text-ink">{idea.title}</p>
                <p className="mt-0.5 text-sm text-ink-soft">{idea.idea}</p>
              </div>
              <button type="button" onClick={() => make(idea)} aria-label={`Make this: ${idea.title}`} className="btn btn-secondary btn-md shrink-0">
                Make this
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-ink-soft">Our AI writes five video ideas for this week from what you told us about your business. Pick one and make it. Planning costs as much as filling the form with our AI, once a week.</p>
      )}
      {problem ? (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {problem}
        </p>
      ) : null}
    </section>
  );
}
