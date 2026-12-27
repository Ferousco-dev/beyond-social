"use client";

import { useState, type ReactNode } from "react";

import { Select } from "@/components/ui/select";

import { saveVideoSettings } from "../actions";
import { sameChoice, settle } from "../save-choice";
import { type VideoSettings } from "../video-settings";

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
 * What an admin switches for new videos: the hidden first picture, the model
 * that makes faces talk, and the voice. The video model is not here. It is
 * Seedance, and only the database can name another Seedance model, so nobody
 * picks by mistake a model that opens every clip on the person's photo.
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
      <h2 className="text-sm font-semibold text-ink">New videos</h2>
      <label className="mt-3 flex items-start gap-2 text-sm text-ink">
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
