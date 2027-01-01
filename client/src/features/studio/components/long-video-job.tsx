"use client";

import { AlertCircle, CheckCircle2, Loader2 } from "@/components/icons";
import { useCallback, useRef, useState } from "react";

import { useOnMount } from "@/lib/hooks/use-page-effects";
import { usePolling } from "@/lib/hooks/use-timers";

import { longVideoStatus } from "@/lib/parallel-calls/calls";
import { handOverLongVideo } from "../assist-actions";
import { mergeServerParts, partsChanged, type ServerLongVideo } from "../core/server-long-video.ts";
import { ownVoiceClips, voiceProgress } from "../core/voice-swap.ts";
import { type LongPart, type ProjectGeneration } from "../core/types.ts";
import { allReady, partReady, partStarts, takeSeconds, videoSeconds } from "../lib/long-schedule.ts";
import { DEFAULT_BUBBLE } from "../core/bubble.ts";
import { endOf } from "../core/find.ts";
import { arrangeParts, captionArrivals, type PartPlacement, type SpokenClip } from "../core/long-layout.ts";
import { makeId } from "../lib/format";
import { mediaRef } from "../lib/media-ref";
import { loadOwnVoice } from "../hooks/use-media-urls";
import { useStudio } from "../store/editor-store";
import { outcomeUnknown, videosPaused } from "@/features/generate-form/attempt";
import { notify } from "@/components/ui/undo-toast";
import { ProgressBar } from "@/components/ui/progress-bar";
import { GenerationProgress } from "./generation-progress";
import { LongVideoFix } from "./long-video-fix";
import { LongVideoRetry } from "./long-video-retry";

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

/**
 * Puts every part that is in on the timeline in its own slot, in order, so
 * the person can play and edit the first parts while the rest are made. A
 * part that lands before an earlier one waits in its slot; a part that turns
 * out shorter than planned pulls the later ones up. Once all are in, the
 * generation stops being "running" in the same edit. Runs when a part or its
 * voice lands, and when the editor opens on a long video.
 */
function placeArrivedParts(): void {
  const store = useStudio.getState();
  const generation = store.history.present.generation;
  const parts = generation?.parts;
  if (!parts || generation.state !== "running" || !parts.some((part) => part.mediaId !== undefined)) return;
  const videoTrack = store.history.present.tracks.find((track) => track.kind === "video");
  const base = generation.timelineStart ?? videoTrack?.items.reduce((latest, item) => Math.max(latest, endOf(item)), 0) ?? 0;
  const starts = partStarts(parts, base);
  /** With a presenter talking over it, the person's own video plays silent under their voice. */
  const presented = parts.some((part) => part.over === true);
  const muted = generation.voiceoverMediaId !== undefined || presented;
  const spoken: SpokenClip[] = [];
  const placements: PartPlacement[] = parts.flatMap((part, index): PartPlacement[] => {
    const start = starts[index] ?? base;
    const name = `Part ${index + 1}`;
    if (part.over === true) {
      if (!part.mediaId) return [];
      const src = mediaRef(part.mediaId);
      spoken.push({ src, says: part.says ?? "", start, duration: part.seconds });
      return [{ src, name: "Presenter", kind: "video" as const, start, duration: part.seconds, volume: 1, speech: true, track: "overlay" as const, bubble: DEFAULT_BUBBLE }];
    }
    return [
      ...(part.mediaId
        ? [{ src: mediaRef(part.mediaId), name, kind: "video" as const, start, duration: part.seconds, volume: muted ? 0 : 1, ...(part.talk ? { speech: true } : {}), ...(part.sourceSeconds ? { sourceSeconds: part.sourceSeconds } : {}), ...(part.trimIn ? { trimIn: part.trimIn } : {}) }]
        : []),
      ...(part.voiceMediaId ? [{ src: mediaRef(part.voiceMediaId), name: `${name} voice`, kind: "audio" as const, start, duration: takeSeconds(parts, index), volume: 1, speech: true }] : []),
    ];
  });
  const finished = allReady(parts);
  const total = videoSeconds(parts);
  if (finished && generation.voiceoverMediaId) {
    const length = Math.max(1, generation.voiceoverSeconds ?? total);
    placements.push({ src: mediaRef(generation.voiceoverMediaId), name: "Voiceover", kind: "audio", start: base, duration: length, volume: 1, speech: true });
  }
  const error = store.edit((project) => {
    const laidOut = arrangeParts(project, placements, makeId);
    const arranged = laidOut.ok ? captionArrivals(project, laidOut.value, spoken, makeId) : laidOut;
    if (!arranged.ok || !arranged.value.generation) return arranged;
    const next = { ...arranged.value.generation, timelineStart: base, ...(finished ? { state: "completed" as const, message: "Every part is on your timeline, in order." } : {}) };
    return { ok: true, value: { ...arranged.value, generation: next } };
  });
  if (error) saveParts((current) => current, "failed", error);
  else if (finished) notify("Your video is ready. Every part is on your timeline.");
}

/** Folds the server's progress into the project: arrived clips are placed, and a failed video says so. */
function applyServer(video: ServerLongVideo): void {
  const store = useStudio.getState();
  const generation = store.history.present.generation;
  if (!generation?.parts || generation.state !== "running") return;
  const merged = mergeServerParts(generation.parts, video);
  if (generation.longVideoId !== video.id || partsChanged(generation.parts, merged)) {
    store.edit((project) =>
      project.generation ? { ok: true, value: { ...project, generation: { ...project.generation, longVideoId: video.id, parts: merged } } } : { ok: true, value: project },
    );
    placeArrivedParts();
  }
  if (video.state === "failed") saveParts((current) => current, "failed", video.message ?? "The video could not be made. You were not charged.");
}

/** Loads again each clip whose own voice has arrived, so it plays with it without a refresh. */
function takeOwnVoices(video: ServerLongVideo): void {
  for (const id of ownVoiceClips(video)) void loadOwnVoice(id);
}

/** A video started before start times were saved gets one now, so the next visit carries on from here. */
function rememberStart(): void {
  useStudio.getState().edit((project) => {
    const generation = project.generation;
    if (!generation || generation.state !== "running" || generation.startedAt !== undefined) return { ok: true, value: project };
    return { ok: true, value: { ...project, generation: { ...generation, startedAt: Date.now() } } };
  });
}

/**
 * Follows a long video the server is making. The editor hands the video over
 * once, then reads its progress; the server makes every part, remakes one
 * that fails, and emails when it is done, so this page can be closed at any
 * time. Each clip drops onto the timeline as it arrives.
 */
export function LongVideoJob() {
  const generation = useStudio((state) => state.history.present.generation);
  const parts: Parts = generation?.parts ?? NO_PARTS;
  const running = generation?.state === "running";
  const [video, setVideo] = useState<ServerLongVideo | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const busy = useRef(false);
  const retried = useRef(false);

  const follow = useCallback(async (): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    try {
      const store = useStudio.getState();
      const current = store.history.present.generation;
      if (!current?.parts || current.state !== "running") return;
      const result = current.longVideoId
        ? await longVideoStatus(current.longVideoId)
        : store.projectId
          ? await handOverLongVideo(store.projectId, current)
          : null;
      if (!result) return;
      if (!result.ok) {
        if (!current.longVideoId && (videosPaused(result.code) || (retried.current && !outcomeUnknown(result.code)))) {
          retried.current = false;
          saveParts((kept) => kept, "failed", result.message);
          return;
        }
        setProblem(result.message);
        return;
      }
      retried.current = false;
      setProblem(null);
      setVideo(result.video);
      applyServer(result.video);
      takeOwnVoices(result.video);
    } finally {
      busy.current = false;
    }
  }, []);

  const followVoices = useCallback(async (): Promise<void> => {
    const id = useStudio.getState().history.present.generation?.longVideoId;
    if (!id) return;
    const result = await longVideoStatus(id);
    if (!result.ok) return;
    setVideo(result.video);
    takeOwnVoices(result.video);
  }, []);
  const voices = voiceProgress(video && video.id === generation?.longVideoId ? video : null);

  usePolling(() => void follow(), running ? 5_000 : null, generation?.longVideoId);
  usePolling(() => void followVoices(), !running && voices.cloning > 0 ? 5_000 : null, generation?.longVideoId);
  useOnMount(() => {
    rememberStart();
    placeArrivedParts();
    void follow();
    const stopped = useStudio.getState().history.present.generation;
    if (stopped?.state === "completed") void followVoices();
    if (stopped?.state === "failed" && stopped.longVideoId) {
      void longVideoStatus(stopped.longVideoId).then((result) => {
        if (result.ok) setVideo(result.video);
      });
    }
  });

  if (!generation || parts.length === 0) return null;
  if (generation.state === "completed" && voices.cloning === 0) return null;
  const done = parts.filter(partReady).length;
  const total = videoSeconds(parts);
  const complete = generation.state === "completed";
  const failed = generation.state === "failed";
  const current = video && video.id === generation.longVideoId ? video : null;
  const paused = video?.state === "paused";
  const progress = video?.progress ?? (done / parts.length) * 100;

  return (
    <section role="status" aria-live="polite" className="flex shrink-0 items-start gap-3 border-b border-hairline bg-paper px-4 py-3 text-ink sm:px-6">
      {complete ? (
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
      ) : failed ? (
        <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
      ) : (
        <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-primary motion-reduce:animate-none" aria-hidden />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">Long video, {Math.floor(total / 60)}:{String(total % 60).padStart(2, "0")}</p>
        <p className="mt-0.5 text-sm text-ink-soft">
          {complete || failed
            ? generation.message ?? "Every part is on your timeline."
            : paused
              ? video.message
              : problem ?? `${done} of ${parts.length} parts on your timeline. You can close this page.`}
        </p>
        {!complete && !failed && current?.trouble ? (
          <p role="alert" className="mt-1 text-sm font-medium text-destructive">
            {current.trouble}
          </p>
        ) : null}
        {voices.cloning > 0 ? (
          <div className="mt-2 max-w-56">
            <p className="text-xs text-ink-soft">Cloning your voice</p>
            <ProgressBar value={voices.percent} label="Cloning your voice" className="mt-1 h-1" />
          </div>
        ) : null}
        {!complete && current ? <LongVideoFix parts={parts} video={current} /> : null}
        {failed ? (
          <LongVideoRetry
            key={generation.jobId}
            parts={parts}
            sound={generation.sound === true}
            onStart={() => {
              retried.current = true;
              void follow();
            }}
          />
        ) : null}
        {complete || failed ? null : <GenerationProgress reported={progress} running={!paused} label="Long video generation" clips={parts.length} startedAt={generation.startedAt} emailed={generation.notifyEmail ?? true} />}
      </div>
    </section>
  );
}
