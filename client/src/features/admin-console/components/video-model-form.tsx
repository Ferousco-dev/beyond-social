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
          Same person in every part of a long video
          <span className="block text-xs text-ink-soft">
            A long video is made in parts, and the face can change between them. This makes one picture first, so every part shows the same person. About $0.09 more per video. Newer model only.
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
