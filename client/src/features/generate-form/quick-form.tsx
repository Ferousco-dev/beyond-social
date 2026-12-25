"use client";

import { Check, Lightbulb } from "@/components/icons";
import { useState, type ReactNode } from "react";


import { LengthNotes, LengthSelect } from "./length-scroller";
import { spokenText } from "./pacing";
import { FormatPicker } from "./format-picker";
import { CameraPicker } from "./camera-picker";
import { StepAssets } from "./step-assets";
import { ScriptEditor } from "./script-editor";
import { type GenerateFormValues } from "./types";
import { StylePicker } from "./style-picker";

const areaClass =
  "w-full rounded-xl border border-hairline bg-paper px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-soft/70 focus:outline-none focus:border-ink/30 focus:ring-4 focus:ring-ink/5";

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-medium text-ink">{title}</h2>
        {hint ? <span className="text-xs text-ink-soft">{hint}</span> : null}
      </div>
      {children}
    </section>
  );
}

/** Whether the AI has used what is in Extras: nothing typed, typed but not used yet, or already in the script. */
export type ExtrasState = "empty" | "waiting" | "added";

/**
 * Configure video on one screen: three quick picks, who is in it,
 * the script folded away, and one box for anything else. Every other detail
 * (audience, country, tone, language, call to action) is filled in by the AI
 * from the idea given on New Video, and the Extras box is folded in when the person generates.
 */

export function QuickForm({
  values,
  onChange,
  ideaError,
  extras,
  copying = false,
}: {
  values: GenerateFormValues;
  onChange: (patch: Partial<GenerateFormValues>) => void;
  ideaError: string | null;
  extras: ExtrasState;
  /** Made from a pasted video: who and where come first, the rest is folded away. */
  copying?: boolean;
}) {
  const [more, setMore] = useState(false);
  if (copying) {
    return (
      <div className="flex flex-col gap-6">
        <div data-tour="video-assets">
          <StepAssets values={values} onChange={onChange} copying />
        </div>
        <div className="flex flex-col gap-2">
          <Section title="Length">
            <LengthSelect value={values.seconds} onChange={(seconds) => onChange({ seconds })} />
          </Section>
          <LengthNotes value={values.seconds} onChange={(seconds) => onChange({ seconds })} spoken={spokenText(values)} />
        </div>
        <button
          type="button"
          onClick={() => setMore((open) => !open)}
          aria-expanded={more}
          className="btn btn-secondary btn-sm self-start"
        >
          {more ? "Fewer options" : "More options"}
        </button>
        {more ? (
          <div className="flex flex-col gap-6">
            <Section title="Format">
              <FormatPicker platform={values.platform} ratio={values.aspectRatio} onChange={onChange} />
            </Section>
            <ScriptEditor values={values} onChange={onChange} />
            <Section title="Extras" hint="Optional">
              <textarea
                value={values.extras}
                onChange={(event) => onChange({ extras: event.target.value })}
                rows={2}
                maxLength={1000}
                placeholder="For example: end with my phone number"
                className={areaClass}
              />
            </Section>
          </div>
        ) : null}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      {ideaError ? (
        <p
          role="alert"
          className="rounded-xl border border-destructive/40 bg-paper px-3 py-2.5 text-sm text-destructive"
        >
          {ideaError}
        </p>
      ) : null}

      <div data-tour="video-basics" className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-56 flex-1">
              <Section title="Title">
                <input
                  value={values.title}
                  onChange={(event) => onChange({ title: event.target.value })}
                  maxLength={120}
                  placeholder={values.objective.trim().slice(0, 120) || "Untitled project"}
                  aria-label="Project title"
                  className="h-9 w-full rounded-[10px] border border-hairline bg-paper px-3 text-[13px] text-ink placeholder:text-ink-soft/70 focus:border-ink/30 focus:outline-none focus:ring-4 focus:ring-ink/5"
                />
              </Section>
            </div>
            <Section title="Length">
              <LengthSelect value={values.seconds} onChange={(seconds) => onChange({ seconds })} />
            </Section>
          </div>
          <LengthNotes value={values.seconds} onChange={(seconds) => onChange({ seconds })} spoken={spokenText(values)} />
        </div>

        <Section title="Format">
          <FormatPicker platform={values.platform} ratio={values.aspectRatio} onChange={onChange} />
        </Section>
      </div>

      <div className="flex flex-wrap justify-between gap-x-6 gap-y-6">
        <Section title="Look">
          <StylePicker value={values.visualStyle} onChange={(visualStyle) => onChange({ visualStyle })} />
        </Section>
        <Section title="Camera">
          <CameraPicker value={values.camera} onChange={(camera) => onChange({ camera })} />
        </Section>
      </div>

      <div data-tour="video-assets">
        <StepAssets values={values} onChange={onChange} />
      </div>

      <ScriptEditor values={values} onChange={onChange} />

      <Section title="Extras" hint="Optional">
        <textarea
          value={values.extras}
          onChange={(event) => onChange({ extras: event.target.value })}
          rows={2}
          maxLength={1000}
          placeholder="Want something different? For example: aim it at women in Lagos, make it funny, end with a discount code"
          aria-describedby="extras-state"
          className={areaClass}
        />
        {extras === "waiting" ? (
          <p
            id="extras-state"
            className="flex items-center gap-1.5 text-xs text-ink-soft"
          >
            <Lightbulb className="size-3.5 text-primary" aria-hidden />
            We add this to your script when you press Generate video.
          </p>
        ) : extras === "added" ? (
          <p
            id="extras-state"
            className="flex items-center gap-1.5 text-xs text-ink-soft"
          >
            <Check className="size-3.5 text-success" aria-hidden />
            Added to your script.
          </p>
        ) : null}
      </Section>
    </div>
  );
}
