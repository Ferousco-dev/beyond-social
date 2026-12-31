import { samePicture } from "./cards.ts";
import { usable } from "./group-video.ts";
import type { AssetKind } from "./types.ts";

interface Tickable {
  readonly id: string;
  readonly kind: AssetKind;
  readonly label: string;
  readonly file_kind: string;
  readonly consent_at: string | null;
  readonly file_key?: string;
}

/** Whether a file can be put in a video: never a face or voice nobody has agreed to. */
export const canTick = (file: Tickable): boolean => usable([file]).length > 0;

/** Ticks a file on or off. A video has one person and one voice, so another takes its place. Photos add up, in the order they are ticked, and another copy of a ticked one takes its place. */
export function tick<T extends Tickable>(ticked: readonly T[], file: T): readonly T[] {
  if (ticked.some((other) => other.id === file.id)) return ticked.filter((other) => other.id !== file.id);
  if (!canTick(file)) return ticked;
  if (ticked.some((other) => samePicture(other, file))) return ticked.map((other) => (samePicture(other, file) ? file : other));
  return [...ticked.filter((other) => file.kind === "environment" || other.kind !== file.kind), file];
}

/** The number a ticked photo plays at, or null for one not ticked. */
export function placeInVideo(ticked: readonly Tickable[], id: string): number | null {
  const at = ticked.filter((file) => file.kind === "environment").findIndex((file) => file.id === id);
  return at === -1 ? null : at + 1;
}

/** New Video, with everything ticked already in the box. */
export const videoOf = (ticked: readonly Tickable[]): string => `/dashboard/new?pick=${ticked.map((file) => file.id).join(",")}`;
