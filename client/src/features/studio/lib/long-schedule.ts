import type { LongPart } from "../core/types.ts";

/** Words heard over the pictures: their voice is laid under the clip rather than spoken in it. */
function voicedOver(part: LongPart): boolean {
  return (part.says ?? "") !== "" && part.talk !== true;
}

/** The part's clip is in, and so is its voice when that is laid under it. */
export function partReady(part: LongPart): boolean {
  return part.mediaId !== undefined && (!voicedOver(part) || part.inTake === true || part.voiceMediaId !== undefined);
}

/** How long the voice take that starts at a part runs: that part, then every part after it that rides on the take. */
export function takeSeconds(parts: readonly LongPart[], from: number): number {
  let total = parts[from]?.seconds ?? 0;
  for (const next of parts.slice(from + 1)) {
    if (next.inTake !== true) break;
    total += next.seconds;
  }
  return total;
}

/** Every part is in, so the video can be joined. */
export function allReady(parts: readonly LongPart[]): boolean {
  return parts.length > 0 && parts.every(partReady);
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
