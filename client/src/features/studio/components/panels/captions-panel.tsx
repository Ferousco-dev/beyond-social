"use client";

import { markSpeakers } from "../../core/voices.ts";
import { PaidButton } from "@/components/billing/paid-button";
import { Loader2, ZoomIn } from "@/components/icons";
import { useState } from "react";

import { cn } from "@/lib/utils";

import { uploadGroupFile } from "@/features/asset-groups/upload";
import { creditsChanged } from "@/features/billing/live-balance";

import { resolveMediaUrls, transcribeVideo } from "@/lib/parallel-calls/calls";
import { captionsFromWords, DEFAULT_CAPTION_STYLE } from "../../core/captions.ts";
import { projectDuration } from "../../core/find.ts";
import { replaceCaptions, restyleCaptions } from "../../core/ops.ts";
import { hasSound, MAX_SPEECH_SECONDS, wholeTimeline } from "../../core/speech.ts";
import { hasZooms, removeZooms, zoomOnSpeech } from "../../core/speech-zooms.ts";
import { CAPTION_ANIMATIONS, KEY_SCALES, type CaptionAnimation } from "../../core/caption-look.ts";
import { CAPTION_PRESETS, type CaptionPreset, type Project } from "../../core/types.ts";
import { makeId } from "../../lib/format";
import { selectProject, useStudio } from "../../store/editor-store";
import { FontGrid } from "./caption-look-fields";
import { Field } from "./field";

const PRESET_LABEL: Record<CaptionPreset, string> = { pop: "Pop", karaoke: "Karaoke", pill: "Pill", classic: "Classic", box: "Box", minimal: "Minimal" };
const ANIMATION_LABEL: Record<CaptionAnimation, string> = { pop: "Pop", bounce: "Bounce", slide: "Slide", fade: "Fade", type: "Type", none: "None" };
const KEY_SIZES = [{ label: "Same", value: KEY_SCALES[0] }, { label: "Big", value: KEY_SCALES[1] }, { label: "Huge", value: KEY_SCALES[2] }] as const;
const ON_OFF = [{ label: "Off", value: 0 }, { label: "On", value: 1 }] as const;
const SIZES = [{ label: "Small", value: 48 }, { label: "Medium", value: 64 }, { label: "Large", value: 84 }] as const;
const POSITIONS = [{ label: "Top", value: 0.15 }, { label: "Middle", value: 0.5 }, { label: "Bottom", value: 0.8 }] as const;

function currentStyle(project: Project) {
  const first = project.tracks.flatMap((t) => t.items).find((i) => i.kind === "caption");
  return first?.kind === "caption" ? first.style : DEFAULT_CAPTION_STYLE;
}

function restyle(patch: Record<string, unknown>): void {
  useStudio.getState().edit((p) => restyleCaptions(p, patch), `captions:${Object.keys(patch).join(",")}`);
}

const SWATCH = "size-6 cursor-pointer appearance-none overflow-hidden rounded-md border border-hairline bg-transparent p-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-0 [&::-moz-color-swatch]:border-0";

/** Where captioning is: working with what it is doing, or how it ended. Shown in the panel until the next try. */
type Step = { readonly kind: "idle" } | { readonly kind: "busy"; readonly label: string } | { readonly kind: "done" | "failed"; readonly message: string };

/** Listens to the whole video at once, music left out, and lays the captions over it. One charge, however many clips. */
async function captionWholeVideo(project: Project, show: (step: Step) => void): Promise<Step> {
  if (!hasSound(project)) return { kind: "failed", message: "Nothing on the timeline has sound yet. Add a clip with speech or a voice first." };
  const seconds = projectDuration(project);
  if (seconds > MAX_SPEECH_SECONDS) return { kind: "failed", message: `Captions work on videos up to ${Math.floor(MAX_SPEECH_SECONDS / 60)} minutes.` };
  show({ kind: "busy", label: "Getting the sound ready" });
  const { mixSpeech } = await import("../../lib/export");
  const { wav, warnings } = await mixSpeech(project, useStudio.getState().mediaUrls);
  if (!wav) return { kind: "failed", message: warnings[0] ?? "Nothing on the timeline has sound yet. Add a clip with speech or a voice first." };
  show({ kind: "busy", label: "Listening" });
  const uploaded = await uploadGroupFile(new File([wav], "captions.wav", { type: "audio/wav" }));
  if (uploaded.status !== "ok") return { kind: "failed", message: uploaded.message };
  const url = (await resolveMediaUrls([uploaded.mediaId]))[uploaded.mediaId]?.url ?? "";
  if (!url.startsWith("https://")) return { kind: "failed", message: "The sound could not be read back. Try again." };
  const result = await transcribeVideo(url);
  if (!result.ok) return { kind: "failed", message: result.message };
  const captions = captionsFromWords(result.words, wholeTimeline(seconds), makeId, currentStyle(useStudio.getState().history.present));
  if (captions.length === 0) return { kind: "failed", message: "No speech was heard in this video. You were not charged." };
  const error = useStudio.getState().edit((p) => {
    const replaced = replaceCaptions(p, 0, seconds, captions);
    return replaced.ok ? { ok: true, value: markSpeakers(replaced.value, result.words) } : replaced;
  });
  if (error) return { kind: "failed", message: error };
  return { kind: "done", message: `Added ${captions.length} ${captions.length === 1 ? "caption" : "captions"}. Play the video to check them.` };
}

export function CaptionsPanel() {
  const project = useStudio(selectProject);
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const style = currentStyle(project);
  const preset = style.preset ?? "classic";
  const shownAnimation = style.animation ?? (preset === "pop" ? "pop" : "none");
  const busy = step.kind === "busy";

  const generate = async (): Promise<void> => {
    setStep({ kind: "busy", label: "Getting the sound ready" });
    try {
      setStep(await captionWholeVideo(useStudio.getState().history.present, setStep));
    } catch {
      setStep({ kind: "failed", message: "The captions could not be made. Try again; you are not charged for a try that fails." });
    } finally {
      creditsChanged();
    }
  };

  return (
    <div className="space-y-4 p-3">
      <div className="space-y-1.5">
        <PaidButton
          action="editor_captions"
          label="Generate captions"
          busy={busy}
          busyLabel={busy ? `${step.label}…` : undefined}
          icon={<Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden />}
          onClick={() => void generate()}
          className="btn btn-primary btn-sm w-full"
        />
        {step.kind === "done" ? <p role="status" className="text-xs text-success">{step.message}</p> : null}
        {step.kind === "failed" ? <p role="alert" className="text-xs text-destructive">{step.message}</p> : null}
      </div>

      <ZoomButton project={project} />

      <Field label="Style">
        <div className="grid grid-cols-3 gap-1.5">
          {CAPTION_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              aria-pressed={(style.preset ?? "classic") === preset}
              onClick={() => restyle({ preset })}
              className={cn("flex h-11 cursor-pointer flex-col items-center justify-center rounded-lg border bg-canvas text-[10px] leading-3 text-ink-soft focus-visible:outline-2 focus-visible:outline-primary", (style.preset ?? "classic") === preset ? "border-primary" : "border-hairline hover:border-ink-soft")}
            >
              <span className="text-xs font-extrabold leading-4 text-ink">
                Watch <span style={preset === "karaoke" || preset === "pill" ? { color: style.highlight ?? "#ffd400" } : undefined}>this</span>
              </span>
              {PRESET_LABEL[preset]}
            </button>
          ))}
        </div>
      </Field>

      <Field label="Font">
        <FontGrid label="Caption font" value={style.font ?? (preset === "pop" ? "rounded" : undefined)} onPick={(font) => restyle({ font })} />
      </Field>

      <Field label="Animation">
        <div role="group" aria-label="Caption animation" className="grid grid-cols-3 gap-1.5">
          {CAPTION_ANIMATIONS.map((animation) => (
            <button
              key={animation}
              type="button"
              aria-pressed={shownAnimation === animation}
              onClick={() => restyle({ animation })}
              className={cn("h-8 cursor-pointer rounded-full border text-xs focus-visible:outline-2 focus-visible:outline-primary", shownAnimation === animation ? "border-primary bg-primary/10 font-medium text-primary" : "border-hairline text-ink-soft hover:text-ink")}
            >
              {ANIMATION_LABEL[animation]}
            </button>
          ))}
        </div>
      </Field>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-soft">
        <label className="flex cursor-pointer items-center gap-2">
          Text
          <input type="color" aria-label="Caption text colour" value={style.color} onChange={(e) => restyle({ color: e.target.value })} className={SWATCH} />
        </label>
        <label className="flex cursor-pointer items-center gap-2">
          Highlight
          <input type="color" aria-label="Caption highlight colour" value={style.highlight ?? "#ffd400"} onChange={(e) => restyle({ highlight: e.target.value })} className={SWATCH} />
        </label>
        {style.outline ? (
          <label className="flex cursor-pointer items-center gap-2">
            Outline
            <input type="color" aria-label="Caption outline colour" value={style.outline} onChange={(e) => restyle({ outline: e.target.value })} className={SWATCH} />
          </label>
        ) : null}
      </div>

      <Segmented label="Outline" options={ON_OFF} value={style.outline ? 1 : 0} onPick={(on) => restyle({ outline: on ? "#000000" : undefined })} />
      <Segmented label="Capitals" options={ON_OFF} value={style.uppercase ? 1 : 0} onPick={(on) => restyle({ uppercase: on === 1 })} />

      <Segmented label="Size" options={SIZES} value={style.size} onPick={(size) => restyle({ size })} />
      <Segmented label="Position" options={POSITIONS} value={style.y} onPick={(y) => restyle({ y })} />

      <Field label="Key words">
        <FontGrid label="Key word font" value={style.keyFont} none="Same" onPick={(keyFont) => restyle({ keyFont })} />
      </Field>
      <Segmented label="Key word size" options={KEY_SIZES} value={style.keyScale ?? 1} onPick={(keyScale) => restyle({ keyScale })} />
      <Segmented label="Key word capitals" options={ON_OFF} value={style.keyCaps ? 1 : 0} onPick={(on) => restyle({ keyCaps: on === 1 })} />
    </div>
  );
}

/** Brings the picture in closer as phrases are said, or puts it back. It costs nothing: no video is made again. */
function ZoomButton({ project }: { project: Project }) {
  const [error, setError] = useState<string | null>(null);
  const zoomed = hasZooms(project);
  return (
    <div className="space-y-1.5">
      <button
        type="button"
        aria-pressed={zoomed}
        onClick={() => setError(useStudio.getState().edit(zoomed ? removeZooms : zoomOnSpeech, "captions:zoom"))}
        className="btn btn-secondary btn-sm w-full"
      >
        <ZoomIn className="size-3.5" aria-hidden />
        {zoomed ? "Remove zooms" : "Zoom on speech"}
      </button>
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

/** A label on the left and a small joined set of choices on the right, one row tall. */
function Segmented({ label, options, value, onPick }: { label: string; options: readonly { label: string; value: number }[]; value: number | undefined; onPick: (value: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-ink-soft">{label}</span>
      <div role="group" aria-label={label} className="flex rounded-full border border-hairline p-0.5">
        {options.map((option) => (
          <button
            key={option.label}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onPick(option.value)}
            className={cn("h-6 cursor-pointer rounded-full px-2.5 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-primary", value === option.value ? "bg-primary/10 font-medium text-primary" : "text-ink-soft hover:text-ink")}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
