import type { DiscoverPost } from "@/features/discover/types";

import type { VideoCopy } from "./use-video-copy";

/** A stretch of a video, in seconds from its start. */
export interface Part {
  readonly start: number;
  readonly end: number;
}

/** What "Use this video" hands to the form: the video, and how to use it. */
export interface ReferenceChoice {
  readonly url: string;
  /** Our stored copy, so the server does not download it again. */
  readonly mediaId?: string;
  readonly clipStart?: number;
  readonly clipEnd?: number;
  /** The length asked for. Absent lets the script decide. */
  readonly seconds?: number;
}

/** The server reads at most this much of one video, and needs at least a second. */
export const MAX_PART_SECONDS = 600;
export const MIN_PART_SECONDS = 1;

/** All of a video, up to the most the server reads. */
export function fullPart(duration: number | null): Part {
  return { start: 0, end: duration === null ? 0 : Math.min(duration, MAX_PART_SECONDS) };
}

const tenths = (seconds: number): number => Math.round(seconds * 10) / 10;

/** 0:05, 1:30, 12:04. */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/**
 * Turns the choices on the "Use this video" step into what the form needs. A
 * part is sent only when it is less than the whole video, and only with our own
 * copy, because that is the only video that could be trimmed.
 */
export function partChoice({
  post,
  copy,
  duration,
  part,
  length,
}: {
  post: Pick<DiscoverPost, "url">;
  copy: VideoCopy;
  duration: number | null;
  part: Part | null;
  length: "same" | "ai";
}): ReferenceChoice {
  const whole = fullPart(duration);
  const range = part ?? whole;
  const trimmed = part !== null && duration !== null && (part.start > 0.05 || part.end < whole.end - 0.05);
  const stored = copy.status === "ready" ? { mediaId: copy.mediaId } : {};
  const clip = copy.status === "ready" && trimmed ? { clipStart: tenths(range.start), clipEnd: tenths(range.end) } : {};
  const seconds = length === "same" && duration !== null ? { seconds: Math.round(range.end - range.start) } : {};
  return { url: post.url, ...stored, ...clip, ...seconds };
}

/**
 * One key per post per day: opening the same video again that day reuses the
 * copy already made, and the next day, once that copy is deleted, makes a new one.
 */
export function copyKey(post: Pick<DiscoverPost, "platform" | "videoId">, now: Date = new Date()): string {
  return `copy:${post.platform}:${post.videoId}:${now.toISOString().slice(0, 10)}`;
}
