import { partReady } from "../lib/long-schedule.ts";
import { type LongPart, type ProjectGeneration } from "./types.ts";

/** The parts a stopped long video still lacks: no clip, or no voice under it. A person's own footage is never missing. */
export function missingParts(parts: readonly LongPart[]): LongPart[] {
  return parts.filter((part) => !partReady(part));
}

export interface LongRetry {
  readonly generation: ProjectGeneration;
  /** Half-made clips the retry replaces, to be taken off the timeline. */
  readonly dropped: readonly string[];
}

/**
 * A failed long video set going again for its missing parts only. The video
 * and each missing part get fresh keys, because the server answers an old key
 * with the old failed video and its returned credits; the keys are saved with
 * the project, so a reload re-sends the same purchase. Finished parts are
 * untouched. Null when there is nothing to try again, which is also what makes
 * a second press do nothing.
 */
export function retryLongVideo(generation: ProjectGeneration, newKey: () => string, now: number): LongRetry | null {
  const parts = generation.parts;
  if (generation.state !== "failed" || !parts || missingParts(parts).length === 0) return null;
  const dropped = parts.flatMap((part) => (partReady(part) ? [] : [part.mediaId, part.voiceMediaId].filter((id) => id !== undefined)));
  const { message: _message, longVideoId: _longVideoId, ...kept } = generation;
  return {
    dropped,
    generation: {
      ...kept,
      jobId: newKey(),
      state: "running",
      startedAt: now,
      parts: parts.map((part) => {
        if (partReady(part)) return part;
        const { jobId: _jobId, voiceJobId: _voiceJobId, mediaId: _mediaId, voiceMediaId: _voiceMediaId, message: _partMessage, voiceKey, ...rest } = part;
        return { ...rest, key: newKey(), state: "pending" as const, ...(voiceKey !== undefined ? { voiceKey: newKey() } : {}) };
      }),
    },
  };
}

/** What the retry asks before it spends: how many parts, and what they cost at most. */
export function retryQuestion(missing: number, credits: number, spoken: boolean): string {
  return `Make ${missing === 1 ? "the missing part" : `the ${missing} missing parts`} for ${spoken ? "up to " : ""}${credits} credits?`;
}

/** Said in place of the question when the balance cannot cover it; null when it can, or the balance is not known yet. */
export function shortOfCredits(credits: number, balance: number | null): string | null {
  return balance !== null && balance < credits ? `You need ${credits} credits and have ${balance}.` : null;
}
