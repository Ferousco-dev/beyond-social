"use client";

import { useState, type ReactNode } from "react";

import { PaidButton } from "@/components/billing/paid-button";
import { ErrorHelp } from "@/components/billing/error-help";
import { Loader2, Pause, Play } from "@/components/icons";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { creditsChanged } from "@/features/billing/live-balance";
import { DEFAULT_VOICE, VOICES, voiceSample } from "@/features/generate-form/voices";
import { waitForJob } from "@/lib/go-api/wait-for-job";
import { adoptVoice, resolveMediaUrls, voiceStatus } from "@/lib/parallel-calls/calls";

import { startVoice } from "../../assist-actions";
import { jobSettled } from "../../core/job-state.ts";
import { EDITOR_JOB_WAIT_MS } from "../../core/job-timing.ts";
import { addAsset } from "../../core/ops.ts";
import { type Asset } from "../../core/types.ts";
import { MAX_VOICE_CHARS, voiceChars, voiceLabel, voiceUnits } from "../../core/voiceover.ts";
import { audition, stopAudition, usePlaying } from "../../hooks/use-audition";
import { probeDuration } from "../../lib/media";
import { mediaRef } from "../../lib/media-ref";
import { placeAsset } from "../../lib/place-asset";
import { useStudio } from "../../store/editor-store";

type Step =
  | { readonly kind: "idle" }
  | { readonly kind: "busy"; readonly label: string }
  | { readonly kind: "done" }
  | { readonly kind: "failed"; readonly message: string; readonly code?: string };


/** Reads the words aloud, saves the recording and hands it back ready for the timeline. */
async function makeVoiceover(text: string, voice: string, show: (step: Step) => void): Promise<{ readonly step: Step; readonly asset?: Asset }> {
  const started = await startVoice({ text, voice, key: crypto.randomUUID() });
  if (!started.ok) return { step: { kind: "failed", message: started.message, code: started.code } };
  show({ kind: "busy", label: "Recording" });
  const status = await waitForJob({
    jobId: started.jobId,
    check: () => voiceStatus(started.jobId),
    isDone: (s) => jobSettled(s.state),
    timeoutMs: EDITOR_JOB_WAIT_MS,
    alive: () => true,
  });
  if (status === null) return { step: { kind: "failed", message: "This is taking longer than usual. Try again in a few minutes." } };
  if (status.state === "failed" || status.state === "error") return { step: { kind: "failed", message: status.message } };
  show({ kind: "busy", label: "Saving" });
  const adopted = await adoptVoice(started.jobId);
  if (!adopted.ok) return { step: { kind: "failed", message: adopted.message } };
  const url = (await resolveMediaUrls([adopted.mediaId]))[adopted.mediaId]?.url;
  const duration = url ? await probeDuration(url).catch(() => undefined) : undefined;
  const asset: Asset = { src: mediaRef(adopted.mediaId), name: voiceLabel(text), kind: "audio", speech: true, ...(duration ? { duration } : {}) };
  return { step: { kind: "done" }, asset };
}

/** Write words, pick a voice, and the voiceover lands on the timeline at the playhead. */
export function MakeVoiceover() {
  const [text, setText] = useState("");
  const [voice, setVoice] = useState(DEFAULT_VOICE);
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const busy = step.kind === "busy";
  const chars = voiceChars(text);

  const make = async (): Promise<void> => {
    if (chars === 0) return;
    setStep({ kind: "busy", label: "Starting" });
    try {
      const { step: ended, asset } = await makeVoiceover(text, voice, setStep);
      setStep(ended);
      if (!asset) return;
      const refusedWhy = useStudio.getState().edit((p) => addAsset(p, asset));
      if (refusedWhy === null) placeAsset(asset);
      setText("");
    } catch {
      setStep({ kind: "failed", message: "The voiceover was not made. Check your credit balance, then try again." });
    } finally {
      creditsChanged();
    }
  };

  return (
    <section aria-labelledby="make-voiceover" className="space-y-2.5">
      <h3 id="make-voiceover" className="text-xs font-medium text-ink-soft">
        Make a voiceover
      </h3>
      <Textarea
        aria-label="Words to read"
        value={text}
        maxLength={MAX_VOICE_CHARS}
        disabled={busy}
        placeholder="Type what the voice should say"
        onChange={(e) => {
          setText(e.target.value);
          if (step.kind !== "busy") setStep({ kind: "idle" });
        }}
      />
      <div className="flex items-center gap-2">
        <Select
          aria-label="Voice"
          value={voice}
          onValueChange={setVoice}
          disabled={busy}
          className="h-10 min-w-0 flex-1"
          options={VOICES.map((choice) => ({ value: choice.id, label: `${choice.name}, ${choice.note.toLowerCase()}` }))}
        />
        <VoiceSample id={voice} />
      </div>
      <PaidButton
        action="speech_thousand_chars"
        units={voiceUnits(text)}
        label="Make voiceover"
        busy={busy}
        busyLabel={busy ? `${step.label}…` : undefined}
        icon={<Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden />}
        disabled={chars === 0}
        onClick={() => void make()}
        className="btn btn-primary btn-sm w-full"
      />
      {step.kind === "done" ? (
        <p role="status" className="text-xs text-success">
          Added at the playhead.
        </p>
      ) : null}
      {step.kind === "failed" ? (
        <p role="alert" className="text-xs text-destructive">
          {step.message} <ErrorHelp code={step.code} className="font-medium text-ink underline underline-offset-2" />
        </p>
      ) : null}
    </section>
  );
}

/** Plays a few seconds of the chosen voice, so it can be heard before any credits are spent. */
function VoiceSample({ id }: { readonly id: string }): ReactNode {
  const [sample, setSample] = useState<HTMLAudioElement | null>(null);
  const playing = usePlaying(sample);
  const name = VOICES.find((choice) => choice.id === id)?.name ?? "voice";
  return (
    <>
      <audio ref={setSample} src={voiceSample(id)} preload="none" />
      <button
        type="button"
        disabled={!sample}
        aria-label={playing ? `Stop ${name}` : `Hear ${name}`}
        title={playing ? "Stop" : "Hear this voice"}
        onClick={() => (playing ? stopAudition() : sample && audition(sample))}
        className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-hairline bg-paper text-ink hover:bg-cloud focus-visible:bg-cloud focus-visible:text-ink focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:size-4"
      >
        {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
      </button>
    </>
  );
}
