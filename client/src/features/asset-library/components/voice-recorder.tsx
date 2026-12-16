"use client";

import { useRef, useState } from "react";

import { Loader2, Mic, RotateCcw } from "@/components/icons";
import { useAttached } from "@/lib/hooks/use-attached";

import { toVoiceWav } from "../media/to-voice-wav";
import { GOOD_VOICE_SECONDS, MAX_VOICE_SECONDS, clock } from "../media/voice-audio";

type Step =
  | { readonly kind: "idle" }
  | { readonly kind: "recording"; readonly seconds: number }
  | { readonly kind: "converting" }
  | { readonly kind: "recorded"; readonly url: string; readonly seconds: number }
  | { readonly kind: "failed"; readonly message: string };

interface Session {
  readonly stream: MediaStream;
  readonly recorder: MediaRecorder;
  readonly context: AudioContext;
  readonly timer: number;
  frame: number;
}

const MIC_REFUSED = "The browser did not let us use your microphone. Allow it in the address bar, then try again.";

/**
 * Records a voice right on the page while the script is on screen: a live
 * level so you can see the microphone works, a timer, then listen back and
 * keep it or record again. The recording is saved as a WAV the lip-sync reads.
 */
export function VoiceRecorder({ onRecorded }: { readonly onRecorded: (file: File | null) => void }) {
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const level = useRef<HTMLDivElement>(null);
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
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
    } catch {
      setStep({ kind: "failed", message: MIC_REFUSED });
      return;
    }
    const recorder = new MediaRecorder(stream);
    const pieces: Blob[] = [];
    recorder.addEventListener("dataavailable", (event) => pieces.push(event.data));
    recorder.addEventListener("stop", () => {
      release();
      setStep({ kind: "converting" });
      void toVoiceWav(new Blob(pieces, { type: recorder.mimeType }), "My voice.wav").then((made) => {
        if (!made.ok) return setStep({ kind: "failed", message: made.message });
        setStep({ kind: "recorded", url: URL.createObjectURL(made.file), seconds: made.seconds });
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
    const draw = (): void => {
      analyser.getByteTimeDomainData(samples);
      let peak = 0;
      for (const sample of samples) peak = Math.max(peak, Math.abs(sample - 128) / 128);
      if (level.current) level.current.style.transform = `scaleX(${Math.min(1, peak * 1.6)})`;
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

  return (
    <div ref={setRoot} className="flex min-h-32 flex-col items-center justify-center gap-3 rounded-xl border border-hairline px-4 py-5 text-center">
      {step.kind === "recording" ? (
        <>
          <div className="flex w-full max-w-56 items-center gap-3">
            <span className="size-2.5 shrink-0 rounded-full bg-destructive motion-safe:animate-pulse" aria-hidden />
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-cloud" aria-hidden>
              <div ref={level} className="h-full origin-left scale-x-0 rounded-full bg-primary transition-transform duration-75" />
            </div>
            <span role="timer" aria-label="Recording length" className="font-mono text-sm tabular-nums text-ink">
              {clock(step.seconds)}
            </span>
          </div>
          <button type="button" onClick={stop} className="btn btn-primary btn-md">
            <span className="size-3 rounded-[3px] bg-primary-foreground" aria-hidden />
            Stop
          </button>
        </>
      ) : step.kind === "converting" ? (
        <p role="status" className="flex items-center gap-2 text-sm text-ink-soft">
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
          Getting your recording ready
        </p>
      ) : step.kind === "recorded" ? (
        <>
          <audio controls src={step.url} className="w-full max-w-72" aria-label="Your recording" />
          <p className="text-xs text-ink-soft">
            {clock(step.seconds)} recorded.
            {step.seconds < GOOD_VOICE_SECONDS ? ` ${GOOD_VOICE_SECONDS} seconds or more sounds more natural.` : ""}
          </p>
          <button type="button" onClick={again} className="btn btn-ghost btn-sm">
            <RotateCcw aria-hidden />
            Record again
          </button>
        </>
      ) : (
        <>
          <button type="button" onClick={() => void start()} className="btn btn-primary btn-md">
            <Mic aria-hidden />
            Start recording
          </button>
          {step.kind === "failed" ? (
            <p role="alert" className="text-xs text-destructive">
              {step.message}
            </p>
          ) : (
            <p className="text-xs text-ink-soft">Read the script above out loud. Stop when you finish.</p>
          )}
        </>
      )}
    </div>
  );
}
