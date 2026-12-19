"use client";

import { type Route } from "next";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { PlatformLogo } from "@/components/brand/platform-logo";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Clock, Lightbulb } from "@/components/icons";
import { creditsChanged } from "@/features/billing/live-balance";
import { clearDraft } from "@/features/generate-form/draft";
import { useClientValue } from "@/lib/hooks/use-client-value";
import { cn } from "@/lib/utils";

import { basisLine, ideaBrief, lockedLine, lengthLabel, orderIdeas, platformName, shortDate, WEEK_DAYS, weekdayIndex, weekMonday, weekRange, type DatedIdea } from "../week-plan";
import { planWeek, type WeekPlan } from "../week-plan-actions";
import { OWN_IDEA_KEY, type OwnIdea } from "./own-idea-panel";

type Idea = WeekPlan["ideas"][number];

const FOLD_KEY = "bs:week-plan-folded";

/** Whether the person folded the card away last time; open when the browser cannot say. */
function readOpen(): boolean {
  try {
    return window.localStorage.getItem(FOLD_KEY) !== "1";
  } catch {
    return true;
  }
}

/** Each kind of video keeps one colour, so a week reads at a glance. */
const FORMAT_TONE: Readonly<Record<string, string>> = {
  Tip: "text-blue-600 dark:text-blue-400",
  "Behind the scenes": "text-amber-700 dark:text-amber-400",
  "Question answered": "text-emerald-700 dark:text-emerald-400",
  "Product in use": "text-slate-600 dark:text-slate-300",
  Offer: "text-red-600 dark:text-red-400",
  Story: "text-orange-700 dark:text-orange-400",
  Trend: "text-cyan-700 dark:text-cyan-400",
};

/**
 * Five ideas for this week, written by the AI from the person's business, the
 * videos they made and how their posts did. Today's idea leads; "Make this"
 * opens it the same way "Start with my own idea" does.
 */
export function WeekPlanCard({ initial }: { readonly initial: WeekPlan | null }) {
  const router = useRouter();
  const [opening, startOpening] = useTransition();
  const [openingTitle, setOpeningTitle] = useState<string | null>(null);
  const [plan, setPlan] = useState(initial);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const rail = useRef<HTMLOListElement>(null);
  const savedOpen = useClientValue(readOpen, true);
  const [openChoice, setOpenChoice] = useState<boolean | null>(null);
  const open = openChoice ?? savedOpen;
  const ideas = plan && plan.ideas.length > 0 ? plan : null;
  const locked = !ideas && plan?.basis.locked === true ? plan.basis : null;

  function fold(): void {
    setOpenChoice(!open);
    try {
      if (open) window.localStorage.setItem(FOLD_KEY, "1");
      else window.localStorage.removeItem(FOLD_KEY);
    } catch {
      return;
    }
  }

  async function ask(): Promise<void> {
    setWorking(true);
    setProblem(null);
    try {
      const result = await planWeek();
      if (result.ok) setPlan(result.plan);
      else setProblem(result.message);
    } catch {
      setProblem("Your week could not be planned. Try again.");
    } finally {
      setWorking(false);
      creditsChanged();
    }
  }

  function make(idea: Idea): void {
    try {
      clearDraft();
      window.sessionStorage.removeItem("bs:generate-draft");
      window.sessionStorage.removeItem("bs:approved-script");
      window.sessionStorage.removeItem("bs:quick-start");
      const own: OwnIdea = { title: idea.title, objective: ideaBrief(idea), attachments: [] };
      window.sessionStorage.setItem(OWN_IDEA_KEY, JSON.stringify(own));
      setOpeningTitle(idea.title);
      startOpening(() => router.push("/dashboard/videos/new" as Route));
    } catch {
      setProblem("This browser could not save the idea. Check its storage settings and try again.");
    }
  }

  function slide(direction: 1 | -1): void {
    const list = rail.current;
    if (list) list.scrollBy({ left: direction * Math.min(list.clientWidth, 560), behavior: "smooth" });
  }

  const now = new Date();
  const monday = weekMonday(plan?.week ?? "");

  return (
    <section aria-labelledby="week-plan-title" className="mt-6 rounded-2xl border border-hairline bg-paper p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="week-plan-title" className="text-base font-semibold text-ink">
            <button type="button" onClick={fold} aria-expanded={open} aria-controls="week-plan-body" className="flex w-full cursor-pointer flex-wrap items-baseline gap-x-2 text-left">
              Your week
              {monday ? <span className="text-sm font-normal text-ink-soft">{weekRange(monday)}</span> : null}
              <ChevronDown className={cn("size-4 self-center text-ink-soft transition-transform", open ? "rotate-180" : "")} aria-hidden />
            </button>
          </h2>
          {open ? (
            <p className="mt-1 max-w-prose text-sm text-ink-soft">
              {ideas ? basisLine(ideas.basis) : locked ? lockedLine(locked) : "Five video ideas for this week, written for your business. Pick one and make it."}
            </p>
          ) : null}
        </div>
        {open && ideas && ideas.ideas.length > 2 ? (
          <div className="hidden shrink-0 gap-1.5 sm:flex">
            <button type="button" onClick={() => slide(-1)} aria-label="Earlier ideas" className="grid size-9 place-items-center rounded-full border border-hairline text-ink-soft hover:text-ink">
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            <button type="button" onClick={() => slide(1)} aria-label="More ideas" className="grid size-9 place-items-center rounded-full border border-hairline text-ink-soft hover:text-ink">
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
        ) : null}
      </div>

      <div id="week-plan-body" hidden={!open}>
        {ideas ? (
          <ol
            ref={rail}
            aria-label="Ideas for this week"
            className="-mx-4 mt-4 grid snap-x snap-mandatory scroll-px-4 auto-cols-[min(78%,17.5rem)] grid-flow-col grid-rows-[repeat(6,auto)] gap-x-3 overflow-x-auto px-4 pb-1 sm:auto-cols-[17rem] [scrollbar-width:none] sm:-mx-5 sm:scroll-px-5 sm:px-5 [&::-webkit-scrollbar]:hidden"
          >
            {orderIdeas(ideas.ideas, ideas.week, now).map((dated) => (
              <IdeaCard key={`${dated.idea.day}-${dated.idea.title}`} dated={dated} onMake={make} busy={opening} opening={opening && openingTitle === dated.idea.title} />
            ))}
          </ol>
        ) : locked ? (
          <LockedWeek made={locked.videos} unlock={locked.unlock} />
        ) : (
          <EmptyWeek now={now} working={working} onPlan={() => void ask()} />
        )}
      </div>

      {problem ? (
        <p role="alert" className="mt-3 text-xs text-destructive">
          {problem}
        </p>
      ) : null}
    </section>
  );
}

function IdeaCard({ dated, onMake, busy, opening }: { readonly dated: DatedIdea<Idea>; readonly onMake: (idea: Idea) => void; readonly busy: boolean; readonly opening: boolean }) {
  const { idea, when, date } = dated;
  const length = lengthLabel(idea.seconds);
  const platform = platformName(idea.platform);
  const today = when === "today";

  return (
    <li
      className={cn(
        "row-span-6 grid snap-start grid-rows-subgrid rounded-xl border bg-canvas p-4",
        today ? "border-primary/40 ring-1 ring-primary/15" : "border-hairline",
        when === "earlier" && "opacity-80",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-ink-soft">
          <span className="text-ink">{idea.day}</span> {dated.dayIndex < 7 ? shortDate(date) : null}
        </p>
        {today ? (
          <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">Today</span>
        ) : when === "earlier" ? (
          <span className="text-[11px] text-ink-soft">Still worth making</span>
        ) : null}
      </div>

      <div className="mt-3 empty:mt-0">
        {idea.format ? (
          <span className={cn("block w-fit rounded-md bg-current/10 px-2 py-0.5 text-[11px] font-semibold", FORMAT_TONE[idea.format] ?? "text-ink-soft")}>{idea.format}</span>
        ) : null}
      </div>

      <h3 className="mt-2 text-[15px] leading-snug font-semibold text-ink">{idea.title}</h3>
      <p className="mt-1 line-clamp-4 text-sm leading-relaxed text-ink-soft">{idea.idea}</p>

      {idea.why ? (
        <p className="mt-3 flex gap-1.5 self-start rounded-lg bg-cloud px-2.5 py-2 text-xs leading-relaxed text-ink-soft">
          <Lightbulb className="mt-px size-3.5 shrink-0 text-primary" aria-hidden />
          <span className="line-clamp-3">{idea.why}</span>
        </p>
      ) : (
        <span />
      )}

      <div className="flex flex-col justify-end pt-4">
        {platform || length ? (
          <p className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-soft">
            {platform && idea.platform ? (
              <span className="flex items-center gap-1.5">
                <PlatformLogo platform={idea.platform} colour={idea.platform !== "tiktok"} className="size-3.5" />
                {platform}
              </span>
            ) : null}
            {length ? (
              <span className="flex items-center gap-1">
                <Clock className="size-3.5" aria-hidden />
                {length}
              </span>
            ) : null}
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => onMake(idea)}
          disabled={busy}
          aria-busy={opening}
          aria-label={opening ? `Opening: ${idea.title}` : `Make this: ${idea.title}`}
          className={cn("btn btn-md w-full", today ? "btn-primary" : "btn-secondary")}
        >
          {opening ? "Opening…" : "Make this"}
        </button>
      </div>
    </li>
  );
}

/** Before the week is planned: the week itself, with today marked, and one button. */
function LockedWeek({ made, unlock }: { readonly made: number; readonly unlock: number }) {
  return (
    <div className="mt-4 flex items-center gap-3">
      <ol aria-label={`${Math.min(made, unlock)} of ${unlock} videos made`} className="flex flex-1 gap-1.5 sm:max-w-xs">
        {Array.from({ length: unlock }, (_, index) => (
          <li key={index} className={cn("h-1.5 flex-1 rounded-full", index < made ? "bg-primary" : "bg-cloud")} />
        ))}
      </ol>
      <span className="text-xs font-medium text-ink-soft tabular-nums">
        {Math.min(made, unlock)} of {unlock}
      </span>
    </div>
  );
}

function EmptyWeek({ now, working, onPlan }: { readonly now: Date; readonly working: boolean; readonly onPlan: () => void }) {
  const today = weekdayIndex(now);
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - today));

  return (
    <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <ol aria-label="This week" className="grid flex-1 grid-cols-7 gap-1.5 sm:max-w-sm">
        {WEEK_DAYS.map((day, index) => {
          const date = new Date(monday.getTime() + index * 86_400_000);
          return (
            <li
              key={day}
              aria-current={index === today ? "date" : undefined}
              className={cn(
                "flex flex-col items-center rounded-lg border py-2",
                index === today ? "border-primary/40 bg-primary/5 text-ink" : "border-hairline text-ink-soft",
                index < today && "opacity-60",
              )}
            >
              <span className="text-[11px]">{day.slice(0, 3)}</span>
              <span className="text-sm font-semibold">{date.getUTCDate()}</span>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-col items-start gap-1.5 sm:items-end">
        <button type="button" onClick={onPlan} disabled={working} className="btn btn-primary btn-md">
          <CalendarDays className="size-4" aria-hidden />
          {working ? "Planning your week…" : "Plan my week"}
        </button>
      </div>
    </div>
  );
}
