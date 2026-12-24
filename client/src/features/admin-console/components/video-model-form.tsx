"use client";

import { useState, type ReactNode } from "react";

import { Select } from "@/components/ui/select";

import { saveVideoSettings } from "../actions";
import { sameChoice, settle } from "../save-choice";
import { type VideoSettings } from "../video-settings";

const ENGINES = [
  { value: "", label: "Kling 3.0" },
  { value: "kling-4.0", label: "Kling 4.0" },
  { value: "seedance-2.5", label: "Seedance 2.5" },
  { value: "seedance-2.0", label: "Seedance 2.0" },
  { value: "seedance-2.0-fast", label: "Seedance 2.0 Fast" },
  { value: "seedance-2.0-mini", label: "Seedance 2.0 Mini" },
  { value: "happywan", label: "HappyWan" },
  { value: "auto", label: "Gemini picks" },
] as const;

const AUTO_CHOICES = [
  { value: "kling-3.0", label: "Kling 3.0" },
  { value: "kling-4.0", label: "Kling 4.0" },
  { value: "seedance-2.5", label: "Seedance 2.5" },
  { value: "seedance-2.0", label: "Seedance 2.0" },
  { value: "seedance-2.0-fast", label: "Seedance 2.0 Fast" },
  { value: "seedance-2.0-mini", label: "Seedance 2.0 Mini" },
  { value: "happywan", label: "HappyWan" },
] as const;

const LIP_SYNCS = [
  { value: "", label: "Kling avatar (current)" },
  { value: "omnihuman-1-5", label: "OmniHuman 1.5" },
  { value: "omnihuman-2-0", label: "OmniHuman 2.0" },
] as const;

const VOICES = [
  { value: "", label: "ElevenLabs standard (current)" },
  { value: "v4", label: "ElevenLabs v4, more natural" },
] as const;

/**
 * Which models make new videos: the video model, the hidden first picture,
 * the model that makes faces talk, and the voice. The talking choices exist
 * so a paid comparison's winner can be switched on without a release.
 */
export function VideoModelForm({ settings }: { readonly settings: VideoSettings }): ReactNode {
  const [current, setCurrent] = useState<VideoSettings>(settings);
  const [saved, setSaved] = useState<VideoSettings>(settings);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function save(next: VideoSettings): Promise<void> {
    setCurrent(next);
    if (sameChoice(next, saved)) return;
    setNote(null);
    const result = await settle(() => saveVideoSettings(next));
    if (!result.ok) {
      setCurrent(saved);
      setNote({ tone: "error", text: result.message });
      return;
    }
    setSaved(next);
    setNote({ tone: "ok", text: "Saved. New videos use this from now on." });
  }

  return (
    <section className="rounded-xl border border-hairline bg-paper p-4">
      <h2 className="text-sm font-semibold text-ink">Which model makes new videos</h2>
      <fieldset className="mt-3">
        <legend className="sr-only">Which model makes new videos</legend>
        <div className="flex flex-wrap gap-4">
          {ENGINES.map((option) => (
            <label key={option.label} className="flex items-center gap-2 text-sm text-ink">
              <input
                type="radio"
                name="video-engine"
                value={option.value}
                checked={current.engine === option.value}
                onChange={() => {
                  if (option.value === "auto") {
                    setCurrent({ ...current, engine: "auto" });
                    if (current.autoEngines.length >= 2) void save({ ...current, engine: "auto" });
                    return;
                  }
                  if (option.value !== "" && !window.confirm(`Make every new video with ${option.label}? Each second may cost more, and a long video being made right now may mix models.`)) return;
                  void save({ ...current, engine: option.value });
                }}
                className="size-4"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
      {current.engine === "auto" ? (
        <fieldset className="mt-3 rounded-lg border border-hairline p-3">
          <legend className="px-1 text-xs text-ink-soft">Gemini chooses from</legend>
          <div className="flex flex-wrap gap-4">
            {AUTO_CHOICES.map((option) => (
              <label key={option.value} className="flex items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={current.autoEngines.includes(option.value)}
                  onChange={(event) => {
                    const autoEngines = event.target.checked
                      ? [...current.autoEngines, option.value]
                      : current.autoEngines.filter((engine) => engine !== option.value);
                    const next = { ...current, autoEngines };
                    setCurrent(next);
                    if (autoEngines.length >= 2) void save(next);
                  }}
                  className="size-4"
                />
                {option.label}
              </label>
            ))}
          </div>
          {current.autoEngines.length < 2 ? <p className="mt-2 text-xs text-ink-soft">Tick at least two.</p> : null}
        </fieldset>
      ) : null}
      <label className="mt-4 flex items-start gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={current.heroPhotos}
         
          onChange={(event) => void save({ ...current, heroPhotos: event.target.checked })}
          className="mt-0.5 size-4"
        />
        <span>
          Real-looking first picture
          <span className="block text-xs text-ink-soft">
            Draws and checks a real-looking photo before each video, so the same person appears in every part. About $0.20 more per video.
          </span>
        </span>
      </label>
      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-3">
        <label className="flex flex-col gap-1 text-sm text-ink">
          Talking faces
          <Select
            aria-label="Talking faces"
            value={current.lipSync}
           
            onValueChange={(lipSync) => void save({ ...current, lipSync: LIP_SYNCS.find((o) => o.value === lipSync)?.value ?? "" })}
            options={LIP_SYNCS.map((option) => ({ value: option.value, label: option.label }))}
            className="h-8 w-56 text-[13px]"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-ink">
          Voice
          <Select
            aria-label="Voice"
            value={current.voiceModel}
           
            onValueChange={(voiceModel) => void save({ ...current, voiceModel: VOICES.find((o) => o.value === voiceModel)?.value ?? "" })}
            options={VOICES.map((option) => ({ value: option.value, label: option.label }))}
            className="h-8 w-56 text-[13px]"
          />
        </label>
      </div>
      {note ? (
        <p role={note.tone === "error" ? "alert" : "status"} className={`mt-2 text-xs ${note.tone === "error" ? "text-destructive" : "text-success"}`}>
          {note.text}
        </p>
      ) : null}
    </section>
  );
}
