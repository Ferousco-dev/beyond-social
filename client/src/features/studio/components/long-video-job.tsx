"use client";

import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { useCallback, useRef, useState } from "react";

import { type JobView } from "@/lib/go-api/jobs";
import { useJobSocket } from "@/lib/hooks/use-job-socket";
import { useOnMount } from "@/lib/hooks/use-page-effects";
import { usePolling } from "@/lib/hooks/use-timers";

import { adoptVideo, adoptVoice, sceneStatus, startScene, startTalkingScene, startVoice, voiceStatus } from "../assist-actions";
import { type LongPart, type ProjectGeneration } from "../core/types.ts";
import { allReady, firstStep, partReady, partsToStart, stalled, watching, whenStartRefused } from "../lib/long-schedule.ts";
import { placeGeneratedVideo, placeVoiceover } from "../lib/place-generated";
import { useStudio } from "../store/editor-store";
import { GenerationProgress } from "./generation-progress";

type Parts = readonly LongPart[];
const NO_PARTS: Parts = [];

/** Saves a change to the stored parts, so a reload resumes where it was. */
function saveParts(update: (parts: Parts) => Parts, state?: ProjectGeneration["state"], message?: string): void {
  useStudio.getState().edit((project) => {
    const generation = project.generation;
    if (!generation?.parts) return { ok: true, value: project };
    return {
      ok: true,
      value: { ...project, generation: { ...generation, parts: [...update(generation.parts)], state: state ?? generation.state, message: message ?? generation.message } },
    };
  });
}

function patchPart(key: string, change: Partial<LongPart>): void {
  saveParts((parts) => parts.map((part) => (part.key === key ? { ...part, ...change } : part)));
}

/**
 * Once every part is copied in, puts them on the timeline in order with the
 * one voiceover under them, once: the generation stops being "running" in the
 * same step. Runs when a part lands, and when the editor opens on a long video
 * that finished while it was closed.
 */
function placePartsWhenAllReady(): void {
  const generation = useStudio.getState().history.present.generation;
  const parts = generation?.parts;
  if (!parts || generation.state !== "running" || !allReady(parts)) return;
  let error: string | null = null;
  parts.forEach((part, index) => {
    if (error || !part.mediaId) return;
    const placed = placeGeneratedVideo(part.mediaId, part.seconds, `Part ${index + 1}`, generation.voiceoverMediaId ? 0 : 1);
    error = placed.error;
    if (!error && part.voiceMediaId) error = placeVoiceover(part.voiceMediaId, part.seconds, placed.start ?? 0, `Part ${index + 1} voice`).error;
  });
  if (!error && generation.voiceoverMediaId) error = placeVoiceover(generation.voiceoverMediaId, generation.voiceoverSeconds ?? parts.reduce((sum, part) => sum + part.seconds, 0)).error;
  const checked = parts.filter((part) => part.message).length;
  const note = checked === 0 ? "" : ` We spotted a fault in ${checked === 1 ? "one part" : `${checked} parts`} and made it again or returned the credits; point at a part to see which.`;
  saveParts((current) => current, error ? "failed" : "completed", error ?? `Every part is on your timeline, in order.${note}`);
}

type Refusal = { readonly message: string; readonly code?: string };

/** What a refused start means: the part failed, or it waits, with the reason to show (empty for a busy slot). */
type Stop = { readonly kind: "failed" } | { readonly kind: "wait"; readonly reason: string };

function refused(key: string, result: Refusal): Stop {
  if (whenStartRefused(result.code) === "fail") {
    patchPart(key, { state: "failed", message: result.message.slice(0, 300) });
    return { kind: "failed" };
  }
  return { kind: "wait", reason: result.code === "too_many_requests" ? "" : result.message };
}

/**
 * Makes a long video as several clips. At most three render at once (the
 * server's limit), the next starts as one finishes, each finished clip is
 * copied in, and once all are in they are placed on the timeline in order.
 * Progress is stored in the project, so closing the tab only pauses it:
 * clips already rendering carry on, and reopening starts the rest.
 */
export function LongVideoJob() {
  const generation = useStudio((state) => state.history.present.generation);
  const parts: Parts = generation?.parts ?? NO_PARTS;
  const starting = useRef(new Set<string>());
  const [paused, setPaused] = useState<string | null>(null);
  const running = generation?.state === "running";

  const startNext = useCallback(async (): Promise<void> => {
    const current = useStudio.getState().history.present.generation;
    if (!current?.parts || current.state !== "running") return;
    for (const index of partsToStart(current.parts, starting.current.size)) {
      const part = current.parts[index];
      if (!part || starting.current.has(part.key)) continue;
      starting.current.add(part.key);
      const step = firstStep(part);
      let stop: Stop | null = null;
      if (step !== "clip" && part.voiceJobId === undefined) {
        const voice = await startVoice({ text: part.says ?? "", key: part.voiceKey ?? part.key, ...(current.voice ? { voice: current.voice } : {}) });
        if (voice.ok) patchPart(part.key, step === "voice" ? { state: "running", voiceJobId: voice.jobId } : { voiceJobId: voice.jobId });
        else stop = refused(part.key, voice);
      }
      if (step !== "voice" && stop === null) {
        const result = await startScene({
          prompt: part.prompt,
          seconds: part.seconds,
          key: part.key,
          sound: part.says === undefined ? current.sound ?? false : false,
          notifyEmail: false,
          ...(current.aspectRatio ? { aspectRatio: current.aspectRatio } : {}),
          ...(current.imageMediaId ? { imageMediaId: current.imageMediaId } : {}),
          ...(current.look ? { look: current.look } : {}),
        });
        if (result.ok) patchPart(part.key, { state: "running", jobId: result.jobId });
        else stop = refused(part.key, result);
      }
      starting.current.delete(part.key);
      if (stop?.kind === "wait") {
        setPaused(stop.reason === "" ? null : stop.reason);
        return;
      }
      if (stop === null) setPaused(null);
    }
  }, []);

  usePolling(() => void startNext(), running ? 10_000 : null, parts);
  useOnMount(placePartsWhenAllReady);

  if (!generation || parts.length === 0) return null;
  const done = parts.filter(partReady).length;
  const total = parts.reduce((sum, part) => sum + part.seconds, 0);
  const needsYou = stalled(parts);
  const complete = generation.state === "completed";

  return (
    <section role="status" aria-live="polite" className="flex shrink-0 items-start gap-3 border-b border-hairline bg-paper px-4 py-3 text-ink sm:px-6">
      {complete ? (
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
      ) : needsYou ? (
        <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
      ) : (
        <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-primary motion-reduce:animate-none" aria-hidden />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">Long video, {Math.floor(total / 60)}:{String(total % 60).padStart(2, "0")}</p>
        <p className="mt-0.5 text-sm text-ink-soft">
          {complete
            ? generation.message ?? "Every part is on your timeline."
            : paused
              ? `${done} of ${parts.length} parts ready. Paused: ${paused} The rest start by themselves once it refills.`
              : `${done} of ${parts.length} parts ready. It keeps going while you edit, and carries on if you close this page and come back.`}
        </p>
        <GenerationProgress reported={(done / parts.length) * 100} running={!complete && !needsYou} label="Long video generation" />
        <ol className="mt-2 flex flex-wrap gap-2">
          {parts.map((part, index) => (
            <PartStatus key={part.key} part={part} index={index} />
          ))}
        </ol>
      </div>
    </section>
  );
}

/** One part: watched over the socket with a slow poll behind it, copied in once done. */
function PartStatus({ part, index }: { part: LongPart; index: number }) {
  const watch = watching(part);
  const active = watch.voice || watch.clip;
  const busy = useRef(false);
  const watchedJob = watch.voice ? part.voiceJobId : part.jobId;

  const checkVoice = useCallback(async (): Promise<void> => {
    if (!part.voiceJobId) return;
    const status = await voiceStatus(part.voiceJobId);
    if (status.state === "failed") {
      patchPart(part.key, { state: "failed", message: status.message.slice(0, 300) });
      return;
    }
    if (status.state !== "done") return;
    if (part.talk === true) {
      const generation = useStudio.getState().history.present.generation;
      const result = await startTalkingScene({
        voiceJobId: part.voiceJobId,
        look: generation?.look ?? "",
        aspectRatio: generation?.aspectRatio ?? "9:16",
        prompt: part.prompt,
        key: part.key,
      });
      if (result.ok) patchPart(part.key, { jobId: result.jobId });
      else if (whenStartRefused(result.code) === "fail" && result.code !== "not_ready") patchPart(part.key, { state: "failed", message: result.message.slice(0, 300) });
      return;
    }
    const copied = await adoptVoice(part.voiceJobId);
    if (!copied.ok) {
      patchPart(part.key, { state: "failed", message: copied.message.slice(0, 300) });
      return;
    }
    const withVoice = { ...part, voiceMediaId: copied.mediaId };
    patchPart(part.key, { voiceMediaId: copied.mediaId, ...(partReady(withVoice) ? { state: "completed" as const } : {}) });
    placePartsWhenAllReady();
  }, [part]);

  const checkClip = useCallback(async (): Promise<void> => {
    const jobId = part.jobId;
    if (!jobId) return;
    const status = await sceneStatus(jobId);
    if (status.state === "failed") {
      patchPart(part.key, { state: "failed", message: status.message.slice(0, 300) });
    } else if (status.state === "done") {
      const copied = await adoptVideo(jobId);
      if (!copied.ok) {
        patchPart(part.key, { state: "failed", message: copied.message.slice(0, 300) });
        return;
      }
      const seconds = status.seconds ? Math.min(15, Math.max(3, Math.round(status.seconds))) : part.seconds;
      const withClip = { ...part, mediaId: copied.mediaId };
      patchPart(part.key, { mediaId: copied.mediaId, seconds, message: status.note?.slice(0, 300), ...(partReady(withClip) ? { state: "completed" as const } : {}) });
      placePartsWhenAllReady();
    }
  }, [part]);

  const check = useCallback(async (): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (watch.voice) await checkVoice();
      if (watch.clip) await checkClip();
    } finally {
      busy.current = false;
    }
  }, [watch.voice, watch.clip, checkVoice, checkClip]);

  const onUpdate = useCallback((job: JobView) => {
    if (job.status === "completed" || job.status === "failed") void check();
  }, [check]);

  useJobSocket({ jobId: watchedJob ?? "", active, onUpdate, onResync: () => void check(), onConnection: () => undefined });

  usePolling(() => void check(), active ? 5_000 : null, check);

  const label = partReady(part) ? "ready" : part.state === "failed" ? "failed" : part.state === "pending" ? "waiting" : watch.voice ? "recording voice" : "generating";
  return (
    <li className="inline-flex items-center gap-1.5 rounded-full border border-hairline px-2.5 py-1 text-xs" title={part.message}>
      <span className="font-medium">Part {index + 1}</span>
      <span className={part.state === "failed" ? "text-destructive" : "text-ink-soft"}>{label}</span>
      {part.state === "failed" ? (
        <button
          type="button"
          onClick={() =>
            patchPart(part.key, {
              state: "pending",
              key: crypto.randomUUID(),
              ...(part.says ? { voiceKey: crypto.randomUUID() } : {}),
              jobId: undefined,
              voiceJobId: undefined,
              mediaId: undefined,
              voiceMediaId: undefined,
              message: undefined,
            })
          }
          className="cursor-pointer font-medium text-primary underline-offset-2 hover:underline"
        >
          Retry
        </button>
      ) : null}
    </li>
  );
}
