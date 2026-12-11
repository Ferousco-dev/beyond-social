import type { LongPart } from "../core/types.ts";

/** How many clips a person may have rendering at once; the server refuses more. */
export const MAX_IN_FLIGHT = 3;

/** The positions of the parts to start now: the next pending ones, in order, while a slot is free. */
export function partsToStart(parts: readonly LongPart[], inFlightElsewhere = 0): number[] {
  const running = parts.filter((part) => part.state === "running").length + inFlightElsewhere;
  const free = Math.max(0, MAX_IN_FLIGHT - running);
  const start: number[] = [];
  parts.forEach((part, index) => {
    if (part.state === "pending" && start.length < free) start.push(index);
  });
  return start;
}

/** Words heard over the pictures: their voice is laid under the clip rather than spoken in it. */
function voicedOver(part: LongPart): boolean {
  return (part.says ?? "") !== "" && part.talk !== true;
}

/**
 * How a part starts. Said to the camera: the voice first, then the face is
 * lip-synced to it. Heard over the pictures: the voice and a silent clip
 * together. No words: just the clip.
 */
export function firstStep(part: LongPart): "voice" | "voice-and-clip" | "clip" {
  if ((part.says ?? "") === "") return "clip";
  return part.talk === true ? "voice" : "voice-and-clip";
}

/** What a running part is waiting on. */
export function watching(part: LongPart): { voice: boolean; clip: boolean } {
  const running = part.state === "running";
  const voiceDone = part.talk === true ? part.jobId !== undefined : part.voiceMediaId !== undefined;
  return {
    voice: running && part.voiceJobId !== undefined && !voiceDone,
    clip: running && part.jobId !== undefined && part.mediaId === undefined,
  };
}

/** The part's clip is in, and so is its voice when that is laid under it. */
export function partReady(part: LongPart): boolean {
  return part.mediaId !== undefined && (!voicedOver(part) || part.voiceMediaId !== undefined);
}

/** Every part is in, so the video can be joined. */
export function allReady(parts: readonly LongPart[]): boolean {
  return parts.length > 0 && parts.every(partReady);
}

/** Nothing is left to wait for or start, yet some clip failed: the person must act. */
export function stalled(parts: readonly LongPart[]): boolean {
  return parts.some((part) => part.state === "failed") && !parts.some((part) => part.state === "pending" || part.state === "running");
}

/** Refusals that pass on their own: a full slot or a usage limit that refills. */
const WAIT_FOR = new Set(["too_many_requests", "usage_limit", "daily_limit"]);

/** What a part does when the server will not start it: wait and try again later, or fail. */
export function whenStartRefused(code: string | undefined): "wait" | "fail" {
  return code !== undefined && WAIT_FOR.has(code) ? "wait" : "fail";
}

/** Where each part starts on the timeline: after every part before it, in or not, from base. */
export function slotStarts(seconds: readonly number[], base: number): number[] {
  let at = base;
  return seconds.map((length) => {
    const start = at;
    at += length;
    return start;
  });
}

/** Where the first part with no clip yet sits: its number, counted from 1, and its slot's start. */
export interface Gap {
  readonly part: number;
  readonly start: number;
}

/** The first empty slot of a long video being made, or null when nothing is placed yet or none is empty. */
export function firstGap(parts: readonly LongPart[], base: number | undefined): Gap | null {
  if (base === undefined) return null;
  const starts = slotStarts(parts.map((part) => part.seconds), base);
  const index = parts.findIndex((part) => part.mediaId === undefined);
  const start = starts[index];
  return index < 0 || start === undefined ? null : { part: index + 1, start };
}

/** Where playback moving from one time to the next must stop: on reaching the gap, never when it started inside or past it. */
export function stopsAt(gap: Gap | null, from: number, to: number): number | null {
  return gap !== null && from < gap.start && to >= gap.start ? gap.start : null;
}
