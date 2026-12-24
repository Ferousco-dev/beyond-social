"use client";

import { AlertCircle, CheckCircle2, Loader2 } from "@/components/icons";
import { useCallback, useRef, useState } from "react";

import { adoptVideo, quoteScene, sceneStatus } from "@/lib/parallel-calls/calls";
import { startScene } from "../assist-actions";
import { outcomeUnknown } from "@/features/generate-form/attempt";
import { createLiveAvatar, quoteLiveAvatar } from "@/features/live-avatar-flow/actions";
import { retryKey } from "../lib/retry-key.ts";
import { watchStep } from "../lib/watch-step.ts";
import { placeGeneratedVideo } from "../lib/place-generated";
import { GenerationProgress } from "./generation-progress";
import { useJobSocket } from "@/lib/hooks/use-job-socket";
import { usePolling } from "@/lib/hooks/use-timers";
import { type JobView } from "@/lib/go-api/jobs";
import { type ProjectGeneration } from "../core/types.ts";
import { useStudio } from "../store/editor-store";

const WORDS_PER_SECOND = 2.5;

const STAGE_LABELS: Readonly<Record<string, string>> = {
  preparing: "Preparing your files",
  uploading: "Uploading to the generator",
  submitting: "Sending to the generator",
  generating: "Generating",
  remaking: "We spotted a fault, so we are making the video again for free",
};

function estimateSeconds(script: string): number {
  return Math.max(3, Math.min(15, Math.round(script.trim().split(/\s+/).length / WORDS_PER_SECOND)));
}

/** Checks in a row that could not reach the server before the person is told; at one every 3 s, about 15 s. */
const UNREACHABLE_NOTE_AFTER = 5;

/** Watches an avatar generation while the editor remains usable, then places it on the timeline. */

export function LiveAvatarJob({ generation }: { generation: ProjectGeneration }) {
  const { script, state: initialState } = generation;
  const isAvatarGenerator = generation.generator === "live-avatar" || generation.generator === "avatar";
  const [jobId, setJobId] = useState(generation.jobId);
  const initialMessage = initialState === "completed"
    ? "Your video is on this project's timeline."
    : initialState === "failed"
      ? generation.message ?? "This video could not be generated."
      : "Generation is running. You can leave and reopen this project.";
  const [message, setMessage] = useState(initialMessage);
  const [finished, setFinished] = useState(initialState !== "running");
  const [failed, setFailed] = useState(initialState === "failed");
  const [progress, setProgress] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [confirmRetry, setConfirmRetry] = useState(false);
  const refusals = useRef(0);
  const [retryCredits, setRetryCredits] = useState<number | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);
  const adopting = useRef(false);
  const unreachable = useRef(0);

  const saveGenerationState = useCallback((state: ProjectGeneration["state"], detail?: string, nextJobId = jobId, expectedJobId = jobId): void => {
    useStudio.getState().edit((project) => {
      if (project.generation?.jobId !== expectedJobId) return { ok: true, value: project };
      return {
        ok: true,
        value: {
          ...project,
          generation: { ...project.generation, jobId: nextJobId, state, message: detail },
        },
      };
    });
  }, [jobId]);

  /** Checks the video once and, when it is done, puts it on the timeline. */
  const bringIn = useCallback(async (): Promise<void> => {
    const result = await sceneStatus(jobId);
    const step = watchStep(result.state);
    if (result.state === "error") {
      unreachable.current += 1;
      if (unreachable.current >= UNREACHABLE_NOTE_AFTER) setMessage("Your connection to Beyond Social dropped. Your video is still being made, and we keep checking.");
      return;
    }
    unreachable.current = 0;
    if (step === "failed") {
      setFinished(true);
      setFailed(true);
      setMessage(result.state === "failed" ? result.message : "This video could not be generated.");
      saveGenerationState("failed", result.state === "failed" ? result.message : undefined);
      return;
    }
    if (step === "keep-watching" || result.state !== "done") {
      setFailed(false);
      return;
    }
    setMessage("Adding the finished video to your timeline…");
    const copied = await adoptVideo(jobId);
    if (!copied.ok) {
      setFinished(true);
      setFailed(true);
      setMessage(copied.message);
      saveGenerationState("failed", copied.message);
      return;
    }
    // The provider's own reported length comes first; for a Kie scene, the
    // seconds asked for is the next best thing (it is not derived from the
    // script, which is only a word-count guess for avatar speech pacing).
    const seconds = result.seconds ?? generation.seconds ?? estimateSeconds(script);
    const label = isAvatarGenerator ? "Avatar video" : "AI scene";
    const placed = placeGeneratedVideo(copied.mediaId, seconds, label, 1, isAvatarGenerator ? true : undefined);
    setFinished(true);
    setFailed(Boolean(placed.error));
    setMessage(placed.error ?? [`${label} added to your timeline.`, result.note].filter(Boolean).join(" "));
    saveGenerationState(placed.error ? "failed" : "completed", placed.error ?? undefined);
  }, [jobId, saveGenerationState, script, generation.seconds, isAvatarGenerator]);

  /** One check at a time. The lock is always released, so a thrown call cannot leave the spinner on for good. */
  const finish = useCallback(async (): Promise<void> => {
    if (adopting.current) return;
    adopting.current = true;
    try {
      await bringIn();
    } catch {
      unreachable.current += 1;
    } finally {
      adopting.current = false;
    }
  }, [bringIn]);

  const onUpdate = useCallback((job: JobView): void => {
    if (job.status === "failed") {
      setFinished(true);
      setFailed(true);
      const detail = job.error ?? "This video could not be generated.";
      setMessage(detail);
      saveGenerationState("failed", detail);
      return;
    }
    if (job.status === "completed") {
      void finish();
      return;
    }
    setFailed(false);
    setProgress(job.progress);
    setMessage(job.stage ? `${STAGE_LABELS[job.stage] ?? job.stage}…` : isAvatarGenerator ? "Generating your avatar video…" : "Generating your video…");
  }, [finish, saveGenerationState, isAvatarGenerator]);

  const resync = useCallback((): void => {
    void finish();
  }, [finish]);

  useJobSocket({ jobId, active: !finished, onUpdate, onResync: resync, onConnection: () => undefined });

  usePolling(() => void finish(), finished ? null : 3_000, finish);

  async function prepareRetry(): Promise<void> {
    setRetrying(true);
    setRetryError(null);
    try {
      if (generation.generator === "avatar") {
        setRetryError("This video was made with a feature that has been removed. Make a new talking video from New Video.");
        return;
      }
      const current = await sceneStatus(jobId);
      if (current.state === "error") {
        setRetryError(current.message);
        return;
      }
      if (current.state === "done") {
        adopting.current = false;
        setFinished(false);
        setFailed(false);
        setMessage("The video is already generated. Retrying the editor import…");
        void finish();
        return;
      }
      if (current.state === "working") {
        setFinished(false);
        setFailed(false);
        setMessage("This generation is still running. Checking again…");
        return;
      }

      const cost = generation.generator === "live-avatar" && (generation.groupId || generation.faceAssetId)
        ? await quoteLiveAvatar(
            generation.groupId
              ? { groupId: generation.groupId }
              : { voiceAssetIds: generation.voiceAssetId ? [generation.voiceAssetId] : [] },
          )
        : await quoteScene(generation.seconds ?? estimateSeconds(script), generation.sound === true);
      if (cost === null) {
        setRetryError("Could not check the retry cost. Try again in a moment.");
        return;
      }
      setRetryCredits(cost);
      setConfirmRetry(true);
    } catch {
      setRetryError("Could not check this generation. Try again in a moment.");
    } finally {
      setRetrying(false);
    }
  }

  async function retryGeneration(): Promise<void> {
    setRetrying(true);
    setRetryError(null);
    setConfirmRetry(false);
    try {
      if (generation.generator === "avatar") {
        setRetryError("This video was made with a feature that has been removed. Make a new talking video from New Video.");
        return;
      }
      const oldJobId = jobId;
      let nextJobId: string;
      if (generation.generator === "live-avatar" && (generation.groupId || generation.faceAssetId)) {
        const result = await createLiveAvatar({
          ...(generation.faceAssetId
            ? { faceAssetId: generation.faceAssetId, voiceAssetId: generation.voiceAssetId }
            : { groupId: generation.groupId }),
          script,
          prompt: generation.direction ?? "",
          idempotencyKey: retryKey(oldJobId, refusals.current),
        });
        if (result.status !== "ok") {
          if (result.status === "error" && !outcomeUnknown(result.code)) refusals.current += 1;
          setRetryError(result.status === "unconfigured" ? "Avatar generation is not available right now." : result.message);
          return;
        }
        nextJobId = result.job.id;
      } else {
        const result = await startScene({
          prompt: script,
          seconds: generation.seconds ?? estimateSeconds(script),
          key: retryKey(oldJobId, refusals.current),
          aspectRatio: generation.aspectRatio ?? "9:16",
          sound: generation.sound ?? false,
          notifyEmail: generation.notifyEmail ?? false,
          ...(generation.imageMediaId ? { imageMediaId: generation.imageMediaId } : {}),
        });
        if (!result.ok) {
          if (!outcomeUnknown(result.code)) refusals.current += 1;
          setRetryError(result.message);
          return;
        }
        nextJobId = result.jobId;
      }
      setJobId(nextJobId);
      setFinished(false);
      setFailed(false);
      setMessage("Retry queued. Generation is starting…");
      saveGenerationState("running", undefined, nextJobId, oldJobId);
    } catch {
      setRetryError("The retry did not start. Your project is still here, so try again.");
    } finally {
      setRetrying(false);
    }
  }

  return (
    <section role="status" aria-live="polite" className="flex shrink-0 items-start gap-3 border-b border-hairline bg-paper px-4 py-3 text-ink sm:px-6">
      {initialState === "completed" || (finished && message.includes("added to your timeline")) ? (
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
      ) : initialState === "failed" || (finished && message !== "Your video is on this project's timeline.") ? (
        <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
      ) : (
        <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin motion-reduce:animate-none text-primary" aria-hidden />
      )}
      <div className="min-w-0">
        <p className="text-sm font-medium">Video generation</p>
        <p className="mt-0.5 break-words text-sm text-ink-soft">{message}</p>
        <GenerationProgress reported={progress} running={!finished} startedAt={generation.startedAt} emailed={generation.notifyEmail ?? false} />
        {failed ? (
          <div className="mt-2 flex flex-col items-start gap-2">
            {confirmRetry ? (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span>Retry generation for {retryCredits ?? "…"} credits?</span>
                <button type="button" disabled={retrying} onClick={() => void retryGeneration()} className="btn btn-primary btn-md">
                  {retrying ? "Retrying…" : "Confirm retry"}
                </button>
                <button type="button" disabled={retrying} onClick={() => setConfirmRetry(false)} className="min-h-9 rounded-full border border-hairline px-3 text-ink disabled:opacity-50">Cancel</button>
              </div>
            ) : (
              <button type="button" disabled={retrying} onClick={() => void prepareRetry()} className="btn btn-secondary btn-md">
                {retrying ? "Checking generation…" : "Retry generation"}
              </button>
            )}
            {retryError ? <p role="alert" className="text-sm text-destructive">{retryError}</p> : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
