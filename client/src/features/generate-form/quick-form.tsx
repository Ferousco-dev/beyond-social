"use client";

import { Check, Lightbulb } from "@/components/icons";
import { type ReactNode } from "react";

import { Chip } from "@/components/ui/choice-chips";
import { listSeries } from "@/features/series/actions";
import { useLoad } from "@/lib/hooks/use-load";
import { Select } from "@/components/ui/select";

import { COUNTRIES } from "./countries";
import { LengthScroller } from "./length-scroller";
import { spokenText } from "./pacing";
import { SeriesPick } from "./series-pick";
import { FormatPicker } from "./format-picker";
import { CAMERA_KINDS } from "./camera-kinds";
import { HOOK_KINDS } from "./hook-kinds";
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
  cost,
  balance,
}: {
  values: GenerateFormValues;
  onChange: (patch: Partial<GenerateFormValues>) => void;
  ideaError: string | null;
  extras: ExtrasState;
  cost: number | null;
  balance: number | null;
}) {
  const series = useLoad(() => listSeries(), "series");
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

      <Section title="Title">
        <input
          value={values.title}
          onChange={(event) => onChange({ title: event.target.value })}
          maxLength={120}
          placeholder={
            values.objective.trim().slice(0, 120) || "Untitled project"
          }
          aria-label="Project title"
          className={areaClass}
        />
      </Section>

      <div data-tour="video-basics" className="flex flex-col gap-6">
        <Section title="Length">
          <LengthScroller
            value={values.seconds}
            onChange={(seconds) => onChange({ seconds })}
            spoken={spokenText(values)}
            cost={cost}
            balance={balance}
          />
        </Section>

        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <Section title="Format">
            <FormatPicker
              platform={values.platform}
              ratio={values.aspectRatio}
              onChange={onChange}
            />
          </Section>
          <div className="flex flex-col gap-2 sm:items-end">
            <h2 className="text-sm font-medium text-ink">Country</h2>
            <Select
              aria-label="Country"
              value={values.country}
              onValueChange={(country) => onChange({ country })}
              options={[{ value: "", label: "Anywhere" }, ...COUNTRIES]}
              className="h-8 w-44 text-[13px]"
            />
          </div>
        </div>
      </div>

      <Section title="Look" hint="Optional">
        <StylePicker
          value={values.visualStyle}
          onChange={(visualStyle) => onChange({ visualStyle })}
        />
      </Section>

      <Section title="Camera">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Camera">
          {CAMERA_KINDS.map((kind) => (
            <Chip
              key={kind.value || "phone"}
              small
              selected={values.camera === kind.value}
              onClick={() => onChange({ camera: kind.value })}
            >
              {kind.label}
            </Chip>
          ))}
        </div>
      </Section>

      <div data-tour="video-assets">
        <Section title="Assets">
          <StepAssets values={values} onChange={onChange} />
        </Section>
      </div>

      <Section title="Series" hint="Optional">
        <SeriesPick series={series.status === "done" ? series.value : []} values={values} onChange={onChange} />
      </Section>

      <Section title="Hook">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Hook">
          {HOOK_KINDS.map((kind) => (
            <Chip
              key={kind.value || "ai"}
              small
              selected={values.hookKind === kind.value}
              onClick={() => onChange({ hookKind: kind.value })}
            >
              {kind.label}
            </Chip>
          ))}
        </div>
      </Section>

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
