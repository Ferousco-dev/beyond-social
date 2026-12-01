"use client";

import { Check, Lightbulb, Paperclip, Pencil } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Select } from "@/components/ui/select";

import { COUNTRIES } from "./countries";
import { LengthScroller } from "./length-scroller";
import { spokenText, toVideoLength } from "./pacing";
import { FormatPicker } from "./format-picker";
import { StepAssets } from "./step-assets";
import { ScriptEditor } from "./script-editor";
import { type IdeaAttachment } from "./attachments.ts";
import { IdeaComposer } from "./idea-composer";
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
function IdeaField({
  idea,
  attachments,
  error,
  onChange,
  onUploadingChange,
}: {
  idea: string;
  attachments: readonly IdeaAttachment[];
  error: string | null;
  onChange: (patch: Partial<GenerateFormValues>) => void;
  onUploadingChange: (uploading: boolean) => void;
}): ReactNode {
  const [editing, setEditing] = useState(false);
  if (idea.trim() !== "" && !editing && error === null) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-hairline bg-paper py-1.5 pl-3 pr-1.5">
        <p className="min-w-0 flex-1 truncate text-sm text-ink" title={idea}>
          {idea}
        </p>
        {attachments.length > 0 ? (
          <span className="inline-flex shrink-0 items-center gap-1 text-xs text-ink-soft" title={attachments.map((item) => item.name).join(", ")}>
            <Paperclip className="size-3.5" aria-hidden />
            {attachments.length === 1 ? "1 file" : `${attachments.length} files`}
          </span>
        ) : null}
        <button type="button" onClick={() => setEditing(true)} className="btn btn-ghost btn-sm shrink-0">
          <Pencil aria-hidden />
          Edit
        </button>
      </div>
    );
  }
  return (
    <IdeaComposer
      id="field-idea"
      value={idea}
      onChange={(next) => {
        setEditing(true);
        onChange({ idea: next });
      }}
      attachments={attachments}
      onAttachmentsChange={(next) => {
        setEditing(true);
        onChange({ attachments: next });
      }}
      onUploadingChange={onUploadingChange}
      rows={2}
      maxLength={1000}
      autoFocus={editing}
      placeholder="A 15-second promo for our new serum, showing a morning skincare routine. You can paste your product page link too."
      label="Your idea"
      invalid={error !== null}
    />
  );
}

/** Whether our AI has used what is in Extras: nothing typed, typed but not used yet, or already in the script. */
export type ExtrasState = "empty" | "waiting" | "added";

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
  extras,
  onUploadingChange,
}: {
  values: GenerateFormValues;
  onChange: (patch: Partial<GenerateFormValues>) => void;
  onUploadingChange: (uploading: boolean) => void;
  ideaError: string | null;
  extras: ExtrasState;
}) {
  return (
    <div className="flex flex-col gap-6">
      <Section title="Your idea">
        <IdeaField idea={values.idea} attachments={values.attachments} error={ideaError} onChange={onChange} onUploadingChange={onUploadingChange} />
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
          aria-describedby="extras-state"
          className={areaClass}
        />
        {extras === "waiting" ? (
          <p id="extras-state" className="flex items-center gap-1.5 text-xs text-ink-soft">
            <Lightbulb className="size-3.5 text-primary" aria-hidden />
            Our AI adds this to your script when you press Generate video.
          </p>
        ) : extras === "added" ? (
          <p id="extras-state" className="flex items-center gap-1.5 text-xs text-ink-soft">
            <Check className="size-3.5 text-success" aria-hidden />
            Added to your script.
          </p>
        ) : null}
      </Section>
    </div>
  );
}
