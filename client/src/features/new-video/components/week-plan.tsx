"use client";

import Image from "next/image";
import { use, useRef, useState, type ReactNode } from "react";

import { PaidButton } from "@/components/billing/paid-button";
import { PlatformLogo } from "@/components/brand/platform-logo";
import { Play } from "@/components/icons";
import { ProgressBar, useEstimatedProgress } from "@/components/ui/progress-bar";
import { Spinner } from "@/components/ui/spinner";
import { creditsChanged } from "@/features/billing/live-balance";
import { formatViews } from "@/features/discover/lib/platforms";
import { TYPICAL_SEARCH_SECONDS } from "@/features/discover/search-timing";
import { useIndustry } from "@/features/industry/industry-context";
import { cn } from "@/lib/utils";

import { boxIdea, type BoxIdea } from "../ideas";
import { fitsIndustry, lengthLabel, orderIdeas, waitForExamples, weekDates, weekMonday, weekRange, type DatedIdea } from "../week-plan";
import { planWeek, prepareWeek, type WeekExample, type WeekPlan } from "../week-plan-actions";
import { ExampleSheet } from "./example-sheet";

type Idea = WeekPlan["ideas"][number];
const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** The person's week: seven days to plan, then what to make on each of them, each with a real video from their industry that did well. */
export function WeekIdeas({ plan: reading, onUse }: { plan: Promise<WeekPlan | null>; onUse: (idea: BoxIdea) => void }): ReactNode {
  const initial = use(reading);
  const { industry } = useIndustry();
  const [written, setWritten] = useState<WeekPlan | null>(null);
  const [step, setStep] = useState<"Finding top videos" | "Planning" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [watching, setWatching] = useState<Idea | null>(null);
  const [free, setFree] = useState(false);
  const taken = useRef<Idea | null>(null);
  const [now] = useState(() => new Date());
  const plan = written ?? initial;
  const planned = plan !== null && plan.ideas.length > 0 && fitsIndustry(plan.industry, industry);
  const monday = plan ? weekMonday(plan.week) : null;

  async function write(): Promise<void> {
    setStep("Finding top videos");
    setProblem(null);
    setFree(false);
    try {
      await waitForExamples(prepareWeek, pause);
      setStep("Planning");
      const result = await planWeek();
      if (!result.ok) return setProblem(result.message);
      setWritten(result.plan);
      setFree(!result.plan.ideas.some((idea) => idea.example));
    } catch {
      setProblem("Your week could not be planned. Try again.");
    } finally {
      setStep(null);
      creditsChanged();
    }
  }

  function takeFromExample(idea: Idea): void {
    taken.current = idea;
    setWatching(null);
  }

  /** The box can only be moved to once the example has gone. */
  function exampleClosed(): void {
    const idea = taken.current;
    taken.current = null;
    if (idea) onUse(boxIdea(idea));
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
          <PaidButton action="week_plan" label="Plan my week" busy={step !== null} busyLabel={step ?? "Planning"} icon={step ? <Spinner className="size-4" /> : null} onClick={() => void write()} className="btn btn-primary btn-md" />
        )}
      </div>
      {step ? <PlanProgress /> : null}
      {free && planned ? (
        <p role="status" className="mt-2 text-sm text-ink-soft">
          We could not find top videos for {industry || "your industry"} this time, so this plan was free.
        </p>
      ) : null}
      {planned ? (
        <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {orderIdeas(plan.ideas, plan.week, now).map((dated) => (
            <IdeaCard key={`${dated.idea.day}-${dated.idea.title}`} dated={dated} onWatch={() => setWatching(dated.idea)} onUse={() => onUse(boxIdea(dated.idea))} />
          ))}
        </ul>
      ) : (
        <ol aria-hidden className={cn("mt-3 grid grid-cols-7", step && "animate-pulse motion-reduce:animate-none")}>
          {weekDates(plan?.week, now).map((day) => (
            <li key={day.name} className="grid place-items-center gap-1">
              <span className="text-xs text-ink-soft">{day.name.slice(0, 3)}</span>
              <span className={cn("grid size-9 place-items-center rounded-full text-[15px] font-semibold tabular-nums text-ink", day.today && "bg-primary text-primary-foreground")}>{day.date}</span>
            </li>
          ))}
        </ol>
      )}
      {problem ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {problem}
        </p>
      ) : null}
      {watching?.example ? <ExampleSheet title={watching.title} why={watching.why} example={watching.example} onUse={() => takeFromExample(watching)} onClosed={exampleClosed} onClose={() => setWatching(null)} /> : null}
    </section>
  );
}

function PlanProgress(): ReactNode {
  const { value, left } = useEstimatedProgress(0, true, TYPICAL_SEARCH_SECONDS);
  return (
    <div className="mt-3 flex flex-col gap-1.5">
      <ProgressBar value={value} label="Planning your week" />
      <p className="text-xs text-ink-soft">{left}</p>
    </div>
  );
}

function IdeaCard({ dated: { idea, date, when }, onWatch, onUse }: { dated: DatedIdea<Idea>; onWatch: () => void; onUse: () => void }): ReactNode {
  return (
    <li className={cn("flex overflow-hidden rounded-2xl sm:flex-col border border-hairline bg-paper", when === "earlier" && "opacity-60")}>
      {idea.example ? <ExamplePicture example={idea.example} onWatch={onWatch} /> : null}
      <div className="flex min-w-0 flex-1 flex-col p-4">
        <span className={cn("flex items-center gap-1.5 text-[13px] font-medium tabular-nums", when === "today" ? "text-primary" : "text-ink-soft")}>
          {when === "today" ? "Today" : `${idea.day.slice(0, 3)} ${date.getUTCDate()}`}
          {idea.seconds ? <span className="font-normal text-ink-soft">· {lengthLabel(idea.seconds)}</span> : null}
        </span>
        <h3 className="mt-1.5 text-[15px] font-semibold leading-5 text-ink">{idea.title}</h3>
        <p className="mb-4 mt-1 text-sm leading-5 text-ink-soft">{idea.idea}</p>
        <button type="button" onClick={onUse} aria-label={`Make this: ${idea.title}`} className="btn btn-secondary btn-md mt-auto w-full">
          Make this
        </button>
      </div>
    </li>
  );
}

function ExamplePicture({ example, onWatch }: { example: WeekExample; onWatch: () => void }): ReactNode {
  const [missing, setMissing] = useState(false);
  const by = example.handle ? `@${example.handle}` : "this creator";
  return (
    <button type="button" onClick={onWatch} aria-label={`Watch the example by ${by}, ${formatViews(example.views)} views`} className="group relative block w-32 text-left shrink-0 cursor-pointer overflow-hidden bg-black text-white sm:aspect-[4/5] sm:w-full focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
      {example.cover && !missing ? (
        <Image src={example.cover} alt="" fill unoptimized referrerPolicy="no-referrer" onError={() => setMissing(true)} className="object-cover" />
      ) : null}
      <span className="absolute inset-0 grid place-items-center bg-black/10 transition-colors group-hover:bg-black/25">
        <span className="grid size-11 place-items-center rounded-full bg-white text-black">
          <Play className="size-5 translate-x-px" aria-hidden />
        </span>
      </span>
      <span className="absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-x-1.5 bg-linear-to-t from-black/75 to-transparent px-3 pb-2.5 pt-8 text-[13px] font-medium">
        <PlatformLogo platform={example.platform} colour={false} className="size-3.5 shrink-0" />
        <span className="min-w-0 flex-1 truncate">{by}</span>
        <span className="w-full shrink-0 tabular-nums sm:w-auto">{formatViews(example.views)} views</span>
      </span>
    </button>
  );
}
