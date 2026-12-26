/**
 * Waiting words for a job with no exact end time: how long is probably left,
 * from the job's own progress when it reports any, else from how long this
 * kind of job usually takes.
 */

/** A bar position that eases toward 92% over the usual time and never reaches 100. */
export function easedPercent(elapsedSeconds: number, typicalSeconds: number): number {
  return 5 + 87 * (1 - Math.exp(-Math.max(0, elapsedSeconds) / typicalSeconds));
}

/**
 * Seconds a job has been running. A saved start time wins, so closing the page
 * and coming back carries on where the wait was; without one (or with one from
 * a clock that is ahead) it counts from when the page opened.
 */
export function elapsedSeconds(job: { readonly startedAt?: number | undefined; readonly openedAt: number; readonly now: number }): number {
  const from = job.startedAt !== undefined && job.startedAt > 0 && job.startedAt <= job.now ? job.startedAt : job.openedAt;
  return Math.max(0, (job.now - from) / 1_000);
}

/** One round of clips, from the first real ones: 285 and 333 seconds, 26 Dec 2026. */
const CLIP_ROUND_SECONDS = 300;

/** How many clips of one video the server makes at once. */
const CLIPS_AT_ONCE = 3;

/** How long a video of this many clips usually takes to make. */
export function usualClipSeconds(clips: number): number {
  return CLIP_ROUND_SECONDS * Math.max(1, Math.ceil(clips / CLIPS_AT_ONCE));
}

function secondsLeft(job: { readonly elapsedSeconds: number; readonly typicalSeconds: number; readonly reported: number; readonly timed?: boolean | undefined }): number {
  if (!job.timed && job.reported >= 10 && job.elapsedSeconds >= 5) return (job.elapsedSeconds * (100 - job.reported)) / job.reported;
  return job.typicalSeconds - job.elapsedSeconds;
}

/** The longest wait ever put in numbers. Past it, a number only worries people and is usually wrong. */
export const LONGEST_SHOWN_SECONDS = 600;

/**
 * "About 2 min left", "About 30 seconds left" or "Almost done". A wait over
 * ten minutes, or one that has run past its usual time, is never given a
 * number: it says the job is still going and how the person will hear. `timed`
 * is for a clip, whose percent names a stage and stands still for minutes.
 */
export function timeLeft(job: { readonly elapsedSeconds: number; readonly typicalSeconds: number; readonly reported: number; readonly emailed?: boolean | undefined; readonly timed?: boolean | undefined }): string {
  const left = secondsLeft(job);
  const hear = job.emailed ? "We'll email you when it's ready." : "You can leave this page.";
  if (left < -job.typicalSeconds * 0.25) return `Taking a little longer than usual. ${hear}`;
  if (left > LONGEST_SHOWN_SECONDS) return `This one takes a while. ${hear}`;
  if (left < 10) return "Almost done";
  if (left < 55) return `About ${Math.max(10, Math.round(left / 10) * 10)} seconds left`;
  return `About ${Math.max(1, Math.round(left / 60))} min left`;
}
