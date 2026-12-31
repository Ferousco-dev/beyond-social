"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";

import { ChevronDown } from "@/components/icons";
import { INDUSTRIES, INDUSTRY_MAX, OTHER_INDUSTRY } from "@/features/auth/schemas";
import { useIndustry } from "@/features/industry/industry-context";
import { saveIndustry } from "@/features/onboarding/actions";
import { cn } from "@/lib/utils";

import { type BoxIdea } from "../ideas";
import { isStarter, starters } from "../starters";
import { prepareWeek } from "../week-plan-actions";

const PILL = "h-9 cursor-pointer rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
const OFF = "border-hairline bg-paper text-ink hover:border-ink/20 hover:bg-cloud";
const ON = "border-primary bg-primary text-primary-foreground";
const NOT_SAVED = "We could not save that. Check your connection and try again.";

/** Ready-made requests for the person's own industry, to press instead of typing from nothing. They step aside once the words are the person's own. */
export function StarterRow({ wish, place, onUse }: { wish: string; place: string; onUse: (idea: BoxIdea) => void }): ReactNode {
  const { industry } = useIndustry();
  const [changing, setChanging] = useState(false);
  if (!isStarter(wish, industry, place)) return null;
  if (industry === "" || changing) return <IndustryPick onDone={() => setChanging(false)} />;
  return (
    <div role="group" aria-label="Ideas to start from" className="flex flex-wrap gap-2">
      <button type="button" aria-label={`Your industry: ${industry}. Change it`} onClick={() => setChanging(true)} className="inline-flex h-9 max-w-full cursor-pointer items-center gap-1 rounded-full bg-cloud px-4 text-sm font-medium text-ink-soft transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
        <span className="truncate">{industry}</span>
        <ChevronDown className="size-4 shrink-0" aria-hidden />
      </button>
      {starters(industry, place).map((starter) => {
        const on = starter.wish === wish;
        return (
          <button key={starter.label} type="button" aria-pressed={on} onClick={() => onUse(starter)} className={cn(PILL, on ? ON : OFF)}>
            {starter.label}
          </button>
        );
      })}
    </div>
  );
}

/** Asks what the person does, once. The answer shows at once and is taken back if it could not be saved. */
function IndustryPick({ onDone }: { onDone: () => void }): ReactNode {
  const { industry, choose } = useIndustry();
  const listed = INDUSTRIES.some((name) => name === industry);
  const [typing, setTyping] = useState(industry !== "" && !listed);
  const [typed, setTyped] = useState(listed ? "" : industry);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  function save(next: string): void {
    setProblem(null);
    const first = industry === "";
    startSaving(async () => {
      const saved = await saveIndustry({ industry: next }).catch(() => ({ ok: false as const, message: NOT_SAVED }));
      if (!saved.ok) return setProblem(saved.message);
      choose(next);
      onDone();
      if (first) void prepareWeek().catch(() => undefined);
    });
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    const own = typed.trim();
    if (own !== "") save(own);
  }

  return (
    <section aria-labelledby="industry-heading" className="flex flex-col gap-3">
      <h2 id="industry-heading" className="text-sm font-semibold text-ink">
        What industry are you in?
      </h2>
      <div role="group" aria-labelledby="industry-heading" aria-busy={saving} className="flex flex-wrap gap-2">
        {INDUSTRIES.map((name) => {
          const on = name === OTHER_INDUSTRY ? typing : !typing && name === industry;
          return (
            <button key={name} type="button" aria-pressed={on} disabled={saving} onClick={() => (name === OTHER_INDUSTRY ? setTyping(true) : save(name))} className={cn(PILL, "disabled:cursor-default disabled:opacity-60", on ? ON : OFF)}>
              {name}
            </button>
          );
        })}
      </div>
      {typing ? (
        <form onSubmit={submit} className="flex max-w-sm items-center gap-1 rounded-full border border-hairline bg-paper p-1 pl-4 focus-within:border-ink/30">
          <input autoFocus aria-label="Your industry" placeholder="Car dealer" maxLength={INDUSTRY_MAX} value={typed} onChange={(event) => setTyped(event.target.value)} className="h-9 min-w-0 flex-1 bg-transparent text-base text-ink placeholder:text-ink-soft focus:outline-none focus-visible:outline-none" />
          <button type="submit" disabled={saving || typed.trim() === ""} className="btn btn-primary btn-sm h-9 shrink-0 px-4">
            Save
          </button>
        </form>
      ) : null}
      {problem ? (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      ) : null}
    </section>
  );
}
