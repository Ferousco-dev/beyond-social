"use client";

import { useState, type ReactNode } from "react";

import { saveVideoSettings } from "../actions";

type Engine = "" | "kling-4.0";

/**
 * Which model new clips are made with, and whether long videos on Kling 4.0
 * start from one hero photo so every part shows the same person and place.
 * Both start off; run one paid test before turning either on for everyone.
 */
export function VideoModelForm({ engine, heroPhotos }: { readonly engine: Engine; readonly heroPhotos: boolean }): ReactNode {
  const [current, setCurrent] = useState({ engine, heroPhotos });
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function save(next: { engine: Engine; heroPhotos: boolean }): Promise<void> {
    setPending(true);
    setNote(null);
    const result = await saveVideoSettings(next.engine, next.heroPhotos);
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
      <h2 className="text-sm font-semibold text-ink">Video model</h2>
      <p className="mt-1 text-xs text-ink-soft">
        Kling 4.0 always makes sound. At KIE it costs about twice as much a second as Kling 3.0 without sound, and about one and a half times Kling 3.0 with sound. Its price is the &ldquo;Making a video with Kling 4.0&rdquo; action below; customers see it only while Kling 4.0 is on.
      </p>
      <fieldset className="mt-3" disabled={pending}>
        <legend className="sr-only">Video model</legend>
        <div className="flex flex-wrap gap-4">
          {([
            { value: "", label: "Kling 3.0" },
            { value: "kling-4.0", label: "Kling 4.0" },
          ] as const).map((option) => (
            <label key={option.label} className="flex items-center gap-2 text-sm text-ink">
              <input
                type="radio"
                name="video-engine"
                value={option.value}
                checked={current.engine === option.value}
                onChange={() => {
                  if (option.value === "kling-4.0" && !window.confirm("Make every new video with Kling 4.0? It costs more for each second, and a long video already being made may mix both models.")) return;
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
          Hero photo for long videos
          <span className="block text-xs text-ink-soft">
            Works with Kling 4.0. One photo of who is on camera and where is made first (about $0.09), and every part follows it, so the face stays the same.
          </span>
        </span>
      </label>
      {note ? (
        <p role={note.tone === "error" ? "alert" : "status"} className={`mt-2 text-xs ${note.tone === "error" ? "text-destructive" : "text-success"}`}>
          {note.text}
        </p>
      ) : null}
    </section>
  );
}
