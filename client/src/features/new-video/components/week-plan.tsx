"use client";

import { use, useState, type ReactNode } from "react";

import { PaidButton } from "@/components/billing/paid-button";
import { PlatformLogo } from "@/components/brand/platform-logo";
import { Spinner } from "@/components/ui/spinner";
import { creditsChanged } from "@/features/billing/live-balance";
import { cn } from "@/lib/utils";

import { boxIdea, type BoxIdea } from "../ideas";
import { lengthLabel, orderIdeas, weekDates, weekMonday, weekRange } from "../week-plan";
import { planWeek, type WeekPlan } from "../week-plan-actions";

/** The person's week: seven days to plan, then what to make on each of them. */
export function WeekIdeas({ plan: reading, onUse }: { plan: Promise<WeekPlan | null>; onUse: (idea: BoxIdea) => void }): ReactNode {
  const initial = use(reading);
  const [written, setWritten] = useState<WeekPlan | null>(null);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [now] = useState(() => new Date());
  const plan = written ?? initial;
  const planned = plan !== null && plan.ideas.length > 0;
  const monday = plan ? weekMonday(plan.week) : null;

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
    <section aria-labelledby="week-heading" className="mt-9">
      <div className="flex min-h-10 items-center justify-between gap-3">
        <h2 id="week-heading" className="text-base font-semibold text-ink">
          Your week
        </h2>
        {planned ? (
          <span className="text-sm text-ink-soft">{monday ? weekRange(monday) : null}</span>
        ) : (
          <PaidButton action="week_plan" label="Plan my week" busy={working} busyLabel="Planning" icon={working ? <Spinner className="size-4" /> : null} onClick={() => void write()} className="btn btn-primary btn-md" />
        )}
      </div>
      {planned ? (
        <ul className="mt-2 divide-y divide-hairline">
          {orderIdeas(plan.ideas, plan.week, now).map(({ idea, dayIndex, date, when }, index, all) => (
            <li key={`${idea.day}-${idea.title}`}>
              <button
                type="button"
                onClick={() => onUse(boxIdea(idea))}
                aria-label={`Make this: ${idea.title}`}
                className={cn("-mx-3 flex w-[calc(100%+1.5rem)] cursor-pointer items-center gap-4 rounded-2xl px-3 py-4 text-left transition-colors hover:bg-cloud focus-visible:outline-2 focus-visible:outline-primary", when === "earlier" && "opacity-55")}
              >
                {all[index - 1]?.dayIndex === dayIndex ? <span className="w-10 shrink-0" /> : <DayMark name={idea.day} date={date.getUTCDate()} today={when === "today"} />}
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-ink">{idea.title}</span>
                  <span className="mt-0.5 line-clamp-2 text-sm leading-5 text-ink-soft">{idea.idea}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2.5 text-sm tabular-nums text-ink-soft">
                  {lengthLabel(idea.seconds)}
                  {idea.platform ? <PlatformLogo platform={idea.platform} className="size-4" /> : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <ol aria-hidden className={cn("mt-3 grid grid-cols-7", working && "animate-pulse motion-reduce:animate-none")}>
          {weekDates(plan?.week, now).map((day) => (
            <li key={day.name} className="grid place-items-center">
              <DayMark name={day.name} date={day.date} today={day.today} />
            </li>
          ))}
        </ol>
      )}
      {problem ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {problem}
        </p>
      ) : null}
    </section>
  );
}

function DayMark({ name, date, today }: { name: string; date: number; today: boolean }): ReactNode {
  return (
    <span className="grid w-10 shrink-0 justify-items-center gap-1">
      <span className="text-xs text-ink-soft">{name.slice(0, 3)}</span>
      <span className={cn("grid size-9 place-items-center rounded-full text-[15px] font-semibold tabular-nums text-ink", today && "bg-primary text-primary-foreground")}>{date}</span>
    </span>
  );
}
