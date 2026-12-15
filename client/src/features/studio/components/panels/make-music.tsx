"use client";

import { useState } from "react";
import { Loader2 } from "@/components/icons";

import { ErrorHelp } from "@/components/billing/error-help";
import { createLibraryAsset } from "@/features/asset-library/actions";
import { invalidateLibrary } from "@/features/asset-library/use-library";
import { waitForJob } from "@/lib/go-api/wait-for-job";
import { cn } from "@/lib/utils";

import { adoptMusicTrack, musicStatus, startMusic } from "../../assist-actions";
import { MAX_MUSIC_WORDS, MUSIC_MOODS, musicLabel, musicSeconds, musicStyle, type MusicMood } from "../../core/ai-music.ts";
import { mediaRef } from "../../lib/media-ref";

/** A made track, saved in "Your music". */
export interface MadeTrack {
  readonly mediaId: string;
  readonly src: string;
  readonly name: string;
  readonly url?: string;
}

type Step =
  | { readonly kind: "idle" }
  | { readonly kind: "busy"; readonly label: string }
  | { readonly kind: "done"; readonly message: string }
  | { readonly kind: "failed"; readonly message: string; readonly code?: string };

const TRACKS = 2;
const WAIT_MS = 6 * 60_000;

/** Makes two tracks of background music as long as the video, saves both, and hands back the first. */
async function makeMusic(style: string, seconds: number, mood: MusicMood, words: string, show: (step: Step) => void): Promise<{ readonly step: Step; readonly first?: MadeTrack }> {
  const started = await startMusic({ style, seconds, key: crypto.randomUUID() });
  if (!started.ok) return { step: { kind: "failed", message: started.message, code: started.code } };
  show({ kind: "busy", label: "Making two tracks" });
  const status = await waitForJob({
    jobId: started.jobId,
    check: () => musicStatus(started.jobId),
    isDone: (s) => s.state !== "working",
    timeoutMs: WAIT_MS,
    alive: () => true,
  });
  if (status === null) return { step: { kind: "failed", message: "This is taking longer than usual. Try again in a few minutes." } };
  if (status.state === "failed" || status.state === "error") return { step: { kind: "failed", message: status.message } };
  show({ kind: "busy", label: "Saving your tracks" });
  const saved: MadeTrack[] = [];
  for (let track = 0; track < TRACKS; track += 1) {
    const adopted = await adoptMusicTrack(started.jobId, track);
    if (!adopted.ok) continue;
    const created = await createLibraryAsset({ kind: "music", label: musicLabel(mood, words, track), mediaId: adopted.mediaId });
    const url = created.status === "ok" ? created.asset.url : undefined;
    saved.push({ mediaId: adopted.mediaId, src: mediaRef(adopted.mediaId), name: musicLabel(mood, words, track), ...(url ? { url } : {}) });
  }
  invalidateLibrary();
  const first = saved[0];
  if (!first) return { step: { kind: "failed", message: "The music was made but could not be saved. Try again." } };
  const message = saved.length === 1 ? "Added to Your music." : `${saved.length} tracks added to Your music.`;
  return { step: { kind: "done", message }, first };
}

/** Background music made by AI, as long as the video. One press makes two tracks to choose from. */
export function MakeMusic({ videoSeconds, onMade }: { readonly videoSeconds: number; readonly onMade: (track: MadeTrack) => void }) {
  const [mood, setMood] = useState<MusicMood>("upbeat");
  const [words, setWords] = useState("");
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const busy = step.kind === "busy";

  const make = async (): Promise<void> => {
    setStep({ kind: "busy", label: "Starting" });
    try {
      const { step: ended, first } = await makeMusic(musicStyle(mood, words), musicSeconds(videoSeconds), mood, words, setStep);
      setStep(ended);
      if (first) onMade(first);
    } catch {
      setStep({ kind: "failed", message: "The music could not be made. Try again; you are not charged for a try that fails." });
    }
  };

  return (
    <section aria-label="Make music" className="space-y-2.5 rounded-lg border border-hairline p-3">
      <h3 className="text-xs font-medium text-ink">Make music</h3>
      <div role="group" aria-label="Mood" className="flex flex-wrap gap-1.5">
        {MUSIC_MOODS.map((m) => (
          <button
            key={m.id}
            type="button"
            disabled={busy}
            aria-pressed={mood === m.id && words.trim() === ""}
            onClick={() => {
              setMood(m.id);
              setWords("");
            }}
            className={cn(
              "cursor-pointer rounded-full border px-3 py-1 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-wait",
              mood === m.id && words.trim() === "" ? "border-primary bg-primary/10 text-ink" : "border-hairline text-ink-soft hover:bg-cloud",
            )}
          >
            {m.label}
          </button>
        ))}
      </div>
      <input
        type="text"
        value={words}
        disabled={busy}
        maxLength={MAX_MUSIC_WORDS}
        onChange={(event) => setWords(event.target.value)}
        placeholder="Or describe it: soft guitar, summer feel"
        aria-label="Describe the music"
        className="h-9 w-full rounded-full border border-hairline bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-soft focus-visible:outline-2 focus-visible:outline-primary"
      />
      <button type="button" disabled={busy} onClick={() => void make()} className="btn btn-primary btn-sm w-full">
        {busy ? <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden /> : null}
        {busy ? `${step.label}…` : "Make music · 10 credits"}
      </button>
      {step.kind === "done" ? <p role="status" className="text-xs text-success">{step.message}</p> : null}
      {step.kind === "failed" ? (
        <p role="alert" className="text-xs text-destructive">
          {step.message} <ErrorHelp code={step.code} className="font-medium text-ink underline underline-offset-2" />
        </p>
      ) : null}
    </section>
  );
}
