import { readAnalysis, startAnalysis, type AnalysisResult } from "@/features/new-video/actions";
import { waitForJob } from "@/lib/go-api/wait-for-job";

import { footageSeconds } from "./long-video";
import { type Tour, type WatchedScene } from "./tour";

/** Longer than this and the words are shared out evenly instead, so starting a video is never held up for long. */
const WATCH_MS = 90_000;

const finished = (result: AnalysisResult): boolean => result.status !== "unread" && (result.status !== "ok" || result.job.analysis !== null || result.job.state === "failed");

/**
 * Has one place video watched and returns what is seen and when. The key is
 * the video itself, so the same video is watched, and paid for, once however
 * many times it is used. Nothing known gives an empty list.
 */
async function watchOne(mediaId: string): Promise<WatchedScene[]> {
  const started = await startAnalysis({ mediaId, idempotencyKey: `tour-${mediaId}` }).catch(() => null);
  if (!started || started.status !== "ok") return [];
  const jobId = started.job.id;
  const done = finished(started) ? started : await waitForJob({ jobId, check: () => readAnalysis(jobId), isDone: finished, timeoutMs: WATCH_MS, alive: () => true });
  if (!done || done.status !== "ok" || !done.job.analysis) return [];
  return done.job.analysis.scenes.flatMap((scene) => (scene.start !== undefined && scene.end !== undefined ? [{ start: scene.start, end: scene.end, visual: scene.visual }] : []));
}

/** What every place video of a tour shows, on the tour's own clock: each video's scenes moved to where that video starts. */
export async function watchTour(tour: Tour): Promise<WatchedScene[]> {
  const watched = await Promise.all(tour.footage.map((shot) => watchOne(shot.mediaId)));
  let at = 0;
  return tour.footage.flatMap((shot, index) => {
    const offset = at;
    at += footageSeconds(shot);
    return (watched[index] ?? []).map((scene) => ({ ...scene, start: scene.start + offset, end: scene.end + offset }));
  });
}
