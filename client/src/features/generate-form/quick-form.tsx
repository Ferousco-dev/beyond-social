"use client";

import { Pencil } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Select } from "@/components/ui/select";

import { COUNTRIES } from "./countries";
import { LengthScroller } from "./length-scroller";
import { spokenText, toVideoLength } from "./pacing";
import { FormatPicker } from "./format-picker";
import { StepAssets } from "./step-assets";
import { ScriptEditor } from "./script-editor";
import { type GenerateFormValues } from "./types";
import { StylePicker } from "./style-picker";

const areaClass =
  "w-full rounded-xl border border-hairline bg-paper px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-soft/70 focus:outline-none focus:border-ink/30 focus:ring-4 focus:ring-ink/5";

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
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

/**
 * The idea, shown as one line with Edit once it is there (from New Video, a
 * draft, or our AI), so it does not take room it does not need. With no idea
 * yet, or when Generate says one is missing, the full box is open to type in.
 */
function IdeaField({ idea, error, onChange }: { idea: string; error: string | null; onChange: (idea: string) => void }): ReactNode {
  const [editing, setEditing] = useState(false);
  if (idea.trim() !== "" && !editing && error === null) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-hairline bg-paper py-1.5 pl-3 pr-1.5">
        <p className="min-w-0 flex-1 truncate text-sm text-ink" title={idea}>
          {idea}
        </p>
        <button type="button" onClick={() => setEditing(true)} className="btn btn-ghost btn-sm shrink-0">
          <Pencil aria-hidden />
          Edit
        </button>
      </div>
    );
  }
  return (
    <textarea
      id="field-idea"
      value={idea}
      onChange={(event) => onChange(event.target.value)}
      rows={2}
      maxLength={1000}
      autoFocus={editing}
      placeholder="A 15-second promo for our new serum, showing a morning skincare routine"
      aria-invalid={error !== null}
      className={areaClass}
    />
  );
}

/**
 * Configure video on one screen: the idea, three quick picks, who is in it,
 * the script folded away, and one box for anything else. Every other detail
 * (audience, country, tone, language, call to action) is filled in by our AI
 * from the idea, and the Extras box is folded in when the person generates.
 */
export function QuickForm({
  values,
  onChange,
  ideaError,
}: {
  values: GenerateFormValues;
  onChange: (patch: Partial<GenerateFormValues>) => void;
  ideaError: string | null;
}) {
  return (
    <div className="flex flex-col gap-6">
      <Section title="Your idea">
        <IdeaField idea={values.idea} error={ideaError} onChange={(idea) => onChange({ idea })} />
        {ideaError ? (
          <span role="alert" className="text-xs text-destructive">
            {ideaError}
          </span>
        ) : null}
      </Section>

      <div data-tour="video-basics" className="flex flex-col gap-6">
        <Section title="Length">
          <LengthScroller value={toVideoLength(values.seconds)} onChange={(seconds) => onChange({ seconds })} spoken={spokenText(values)} />
        </Section>

        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <Section title="Format">
            <FormatPicker platform={values.platform} ratio={values.aspectRatio} onChange={onChange} />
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
        <StylePicker value={values.visualStyle} onChange={(visualStyle) => onChange({ visualStyle })} />
      </Section>

      <div data-tour="video-assets">
        <Section title="Assets">
          <StepAssets values={values} onChange={onChange} />
        </Section>
      </div>

      <ScriptEditor values={values} onChange={onChange} />

      <Section title="Extras" hint="Optional">
        <textarea
          value={values.extras}
          onChange={(event) => onChange({ extras: event.target.value })}
          rows={2}
          maxLength={1000}
          placeholder="Want something different? For example: aim it at women in Lagos, make it funny, end with a discount code"
          className={areaClass}
        />
      </Section>
    </div>
  );
}
