"use client";

import { useRef, useState, type ReactNode } from "react";

import { Loader2, Mic, RotateCcw } from "@/components/icons";
import { useAttached } from "@/lib/hooks/use-attached";

import { toVoiceWav } from "../media/to-voice-wav";
import { useLongVoice } from "../long-voice";
import { MAX_VOICE_SECONDS, clock, voiceNote } from "../media/voice-audio";
import { WAVE_BARS, WAVE_EVERY_MS } from "../media/voice-wave";
import { LiveWave, VoicePlayer, drawLiveWave } from "./voice-wave";

type Step =
  | { readonly kind: "idle" }
  | { readonly kind: "recording"; readonly seconds: number }
  | { readonly kind: "converting" }
  | { readonly kind: "recorded"; readonly url: string; readonly seconds: number; readonly levels: readonly number[] }
  | { readonly kind: "failed"; readonly message: string };

interface Session {
  readonly stream: MediaStream;
  readonly recorder: MediaRecorder;
  readonly context: AudioContext;
  readonly timer: number;
  frame: number;
}

const ROUND = "grid size-12 shrink-0 cursor-pointer place-items-center rounded-full text-white transition-transform active:scale-95 disabled:cursor-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

const MIC_REFUSED = "The browser did not let us use your microphone. Allow it in the address bar, then try again.";

/**
 * Records a voice right on the page while the script is on screen: a live
 * level so you can see the microphone works, a timer, then listen back and
 * keep it or record again. The recording is saved as a WAV the lip-sync reads.
 */
export function VoiceRecorder({ onRecorded, action }: { readonly onRecorded: (file: File | null) => void; readonly action?: ReactNode }) {
  const long = useLongVoice();
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const wave = useRef<HTMLDivElement>(null);
  const session = useRef<Session | null>(null);

  const release = (): void => {
    const live = session.current;
    if (!live) return;
    session.current = null;
    window.clearInterval(live.timer);
    cancelAnimationFrame(live.frame);
    live.stream.getTracks().forEach((track) => track.stop());
    void live.context.close();
  };

  useAttached(root, () => () => {
    if (session.current?.recorder.state === "recording") session.current.recorder.stop();
    release();
  });

  const start = async (): Promise<void> => {
    onRecorded(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, autoGainControl: false, noiseSuppression: true, channelCount: 1 } });
    } catch {
      setStep({ kind: "failed", message: MIC_REFUSED });
      return;
    }
    const recorder = new MediaRecorder(stream);
    const pieces: Blob[] = [];
    const levels: number[] = [];
    recorder.addEventListener("dataavailable", (event) => pieces.push(event.data));
    recorder.addEventListener("stop", () => {
      release();
      setStep({ kind: "converting" });
      void toVoiceWav(new Blob(pieces, { type: recorder.mimeType }), "My voice.wav").then((made) => {
        if (!made.ok) return setStep({ kind: "failed", message: made.message });
        setStep({ kind: "recorded", url: URL.createObjectURL(made.file), seconds: made.seconds, levels });
        onRecorded(made.file);
      });
    });

    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const began = performance.now();
    const timer = window.setInterval(() => {
      const seconds = (performance.now() - began) / 1000;
      setStep({ kind: "recording", seconds });
      if (seconds >= MAX_VOICE_SECONDS && recorder.state === "recording") recorder.stop();
    }, 250);
    const live: Session = { stream, recorder, context, timer, frame: 0 };
    let loudest = 0;
    let noted = began;
    const draw = (now: number): void => {
      analyser.getByteTimeDomainData(samples);
      for (const sample of samples) loudest = Math.max(loudest, Math.abs(sample - 128) / 128);
      if (now - noted >= WAVE_EVERY_MS) {
        levels.push(loudest);
        drawLiveWave(wave.current, levels.slice(-WAVE_BARS));
        loudest = 0;
        noted = now;
      }
      live.frame = requestAnimationFrame(draw);
    };
    session.current = live;
    live.frame = requestAnimationFrame(draw);
    recorder.start(1000);
    setStep({ kind: "recording", seconds: 0 });
  };

  const stop = (): void => {
    if (session.current?.recorder.state === "recording") session.current.recorder.stop();
  };

  const again = (): void => {
    if (step.kind === "recorded") URL.revokeObjectURL(step.url);
    void start();
  };

  const problem = step.kind === "failed" ? step.message : null;
  const note = step.kind === "recorded" ? voiceNote(step.seconds, long) : step.kind === "idle" ? voiceNote(null, long) : null;

  return (
    <div ref={setRoot} className="flex flex-col gap-2 rounded-2xl bg-cloud px-4 py-3.5">
      {step.kind === "recorded" ? (
        <VoicePlayer key={step.url} url={step.url} seconds={step.seconds} levels={step.levels} />
      ) : (
        <div className="flex w-full items-center gap-3">
          {step.kind === "recording" ? (
            <button type="button" onClick={stop} aria-label="Stop recording" className={`${ROUND} bg-destructive`}>
              <span className="size-4 rounded-[4px] bg-white" aria-hidden />
            </button>
          ) : (
            <button type="button" onClick={() => void start()} disabled={step.kind === "converting"} aria-label="Start recording" className={`${ROUND} bg-primary`}>
              {step.kind === "converting" ? <Loader2 className="size-5 animate-spin motion-reduce:animate-none" aria-hidden /> : <Mic className="size-5" aria-hidden />}
            </button>
          )}
          {step.kind === "recording" ? (
            <LiveWave ref={wave} />
          ) : (
            <span role="status" className="flex h-14 min-w-0 flex-1 items-center text-[15px] font-semibold text-ink">
              {step.kind === "converting" ? "Saving your recording" : "Tap and read the words above"}
            </span>
          )}
          <span role="timer" aria-label="Recording length" className="w-10 shrink-0 text-right font-mono text-sm tabular-nums text-ink-soft">
            {clock(step.kind === "recording" ? step.seconds : 0)}
          </span>
        </div>
      )}
      {problem ? (
        <p role="alert" className="text-xs text-destructive">
          {problem}
        </p>
      ) : null}
      {note ? <p className="text-xs text-ink-soft">{note}</p> : null}
      {step.kind === "recorded" || (action && step.kind !== "recording") ? (
        <div className="flex items-center justify-between gap-2 border-t border-hairline pt-2">
          {step.kind === "recorded" ? (
            <button type="button" onClick={again} className="btn btn-ghost btn-sm">
              <RotateCcw aria-hidden />
              Record again
            </button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}
