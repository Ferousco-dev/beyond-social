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

function secondsLeft(job: { readonly elapsedSeconds: number; readonly typicalSeconds: number; readonly reported: number }): number {
  if (job.reported >= 10 && job.elapsedSeconds >= 5) return (job.elapsedSeconds * (100 - job.reported)) / job.reported;
  return job.typicalSeconds - job.elapsedSeconds;
}

/** "About 2 min left", "About 30 seconds left", "Almost done", or that it is running late. */
export function timeLeft(job: { readonly elapsedSeconds: number; readonly typicalSeconds: number; readonly reported: number }): string {
  const left = secondsLeft(job);
  if (left < -job.typicalSeconds * 0.25) return "Taking longer than usual, still working";
  if (left < 10) return "Almost done";
  if (left < 55) return `About ${Math.max(10, Math.round(left / 10) * 10)} seconds left`;
  return `About ${Math.max(1, Math.round(left / 60))} min left`;
}
