"use client";

import { useState, type ReactNode } from "react";

import { Select } from "@/components/ui/select";

import { saveVideoSettings, type VideoSettings } from "../actions";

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
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function save(next: VideoSettings): Promise<void> {
    setPending(true);
    setNote(null);
    const result = await saveVideoSettings(next);
    setPending(false);
    if (!result.ok) {
      setNote({ tone: "error", text: result.message });
      return;
    }
    setCurrent(next);
    setNote({ tone: "ok", text: "Saved. New videos use this from now on." });
  }

  return (
    <section className="rounded-xl border border-hairline bg-paper p-4">
      <h2 className="text-sm font-semibold text-ink">Which model makes new videos</h2>
      <p className="mt-1 text-xs text-ink-soft">
        The newer model looks better and always has sound, but each second costs us about twice as much. Customers pay the &ldquo;Video, newer model&rdquo; price below while it is on.
      </p>
      <fieldset className="mt-3" disabled={pending}>
        <legend className="sr-only">Which model makes new videos</legend>
        <div className="flex flex-wrap gap-4">
          {([
            { value: "", label: "Standard (cheaper)" },
            { value: "kling-4.0", label: "Newer, with sound" },
          ] as const).map((option) => (
            <label key={option.label} className="flex items-center gap-2 text-sm text-ink">
              <input
                type="radio"
                name="video-engine"
                value={option.value}
                checked={current.engine === option.value}
                onChange={() => {
                  if (option.value === "kling-4.0" && !window.confirm("Make every new video with the newer model? Each second costs more, and a long video being made right now may mix both.")) return;
                  void save({ ...current, engine: option.value });
                }}
                className="size-4"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="mt-4 flex items-start gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={current.heroPhotos}
          disabled={pending}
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
            disabled={pending}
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
            disabled={pending}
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
