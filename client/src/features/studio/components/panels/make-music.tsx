"use client";

import { PaidButton } from "@/components/billing/paid-button";
import { useState } from "react";
import { Loader2 } from "@/components/icons";

import { ErrorHelp } from "@/components/billing/error-help";
import { Input } from "@/components/ui/input";
import { creditsChanged } from "@/features/billing/live-balance";
import { adoptMusicTrack, createLibraryAsset, musicStatus } from "@/lib/parallel-calls/calls";
import { invalidateLibrary } from "@/features/asset-library/use-library";
import { waitForJob } from "@/lib/go-api/wait-for-job";

import { jobSettled } from "../../core/job-state.ts";
import { EDITOR_JOB_WAIT_MS } from "../../core/job-timing.ts";
import { startMusic } from "../../assist-actions";
import { MAX_MUSIC_WORDS, musicLabel, musicSeconds, musicStyle } from "../../core/ai-music.ts";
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

/** Makes two tracks of background music as long as the video, saves both, and hands back the first. */
async function makeMusic(words: string, seconds: number, show: (step: Step) => void): Promise<{ readonly step: Step; readonly first?: MadeTrack }> {
  const started = await startMusic({ style: musicStyle(words), seconds, key: crypto.randomUUID() });
  if (!started.ok) return { step: { kind: "failed", message: started.message, code: started.code } };
  show({ kind: "busy", label: "Making two tracks" });
  const status = await waitForJob({
    jobId: started.jobId,
    check: () => musicStatus(started.jobId),
    isDone: (s) => jobSettled(s.state),
    timeoutMs: EDITOR_JOB_WAIT_MS,
    alive: () => true,
  });
  if (status === null) return { step: { kind: "failed", message: "This is taking longer than usual. Try again in a few minutes." } };
  if (status.state === "failed" || status.state === "error") return { step: { kind: "failed", message: status.message } };
  show({ kind: "busy", label: "Saving your tracks" });
  const saved: MadeTrack[] = [];
  for (let track = 0; track < TRACKS; track += 1) {
    const adopted = await adoptMusicTrack(started.jobId, track);
    if (!adopted.ok) continue;
    const created = await createLibraryAsset({ kind: "music", label: musicLabel(words, track), mediaId: adopted.mediaId });
    const url = created.status === "ok" ? created.asset.url : undefined;
    saved.push({ mediaId: adopted.mediaId, src: mediaRef(adopted.mediaId), name: musicLabel(words, track), ...(url ? { url } : {}) });
  }
  invalidateLibrary();
  const first = saved[0];
  if (!first) return { step: { kind: "failed", message: "The music was made but could not be saved. Try again." } };
  const message = saved.length === 1 ? "Added to Your music." : `${saved.length} tracks added to Your music.`;
  return { step: { kind: "done", message }, first };
}

/** Background music made by AI, as long as the video. One press makes two tracks to choose from. */
export function MakeMusic({ videoSeconds, onMade }: { readonly videoSeconds: number; readonly onMade: (track: MadeTrack) => void }) {
  const [words, setWords] = useState("");
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const busy = step.kind === "busy";
  const empty = musicStyle(words) === "";

  const make = async (): Promise<void> => {
    if (empty) return;
    setStep({ kind: "busy", label: "Starting" });
    try {
      const { step: ended, first } = await makeMusic(words, musicSeconds(videoSeconds), setStep);
      setStep(ended);
      if (first) onMade(first);
    } catch {
      setStep({ kind: "failed", message: "The music was not made. Check your credit balance, then try again." });
    } finally {
      creditsChanged();
    }
  };

  return (
    <section aria-label="Make music" className="space-y-2.5 rounded-lg border border-hairline p-3">
      <h3 className="text-xs font-medium text-ink">Make music</h3>
      <Input
        value={words}
        disabled={busy}
        maxLength={MAX_MUSIC_WORDS}
        onChange={(event) => setWords(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") void make();
        }}
        placeholder="Soft guitar, summer feel"
        aria-label="Describe the music"
        className="h-10"
      />
      <PaidButton
        action="ai_music"
        label="Make music"
        busy={busy}
        busyLabel={busy ? `${step.label}…` : undefined}
        icon={<Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden />}
        disabled={empty}
        onClick={() => void make()}
        className="btn btn-primary btn-sm w-full"
      />
      {step.kind === "done" ? <p role="status" className="text-xs text-success">{step.message}</p> : null}
      {step.kind === "failed" ? (
        <p role="alert" className="text-xs text-destructive">
          {step.message} <ErrorHelp code={step.code} className="font-medium text-ink underline underline-offset-2" />
        </p>
      ) : null}
    </section>
  );
}
