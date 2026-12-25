import { groupVideoStart, MAX_GROUP_PLACES, usable } from "../asset-library/group-video.ts";
import type { AssetKind } from "../asset-library/types.ts";
import type { ChosenPerson, OwnIdea } from "./handoff.ts";

export const BOX_LENGTHS = [15, 30, 60, 90, 120, 180] as const;
export const DEFAULT_LENGTH = 30;
export const SHORTEST = BOX_LENGTHS[0];
export const LONGEST = 180;
export const LENGTH_STEP = 5;

/** A length in words: "45 sec", "1 min", "1 min 30 sec". */
export function lengthText(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return [minutes > 0 ? `${minutes} min` : "", rest > 0 ? `${rest} sec` : ""].filter(Boolean).join(" ");
}

export interface BoxFile {
  readonly id: string;
  readonly kind: AssetKind;
  readonly label: string;
  readonly file_kind: string;
  readonly consent_at: string | null;
}

/** Everything in one asset a video can use: one face, one voice, and as many places as fit. */
export function wholeAsset<T extends BoxFile>(items: readonly T[]): T[] {
  return items.reduce<T[]>((picked, item) => (picked.some((other) => other.id === item.id) ? picked : togglePick(picked, item, false)), []);
}

/**
 * Ticks a file on or off. A video has one face and one voice, so ticking
 * another replaces the first when `swap` is on. Past the most places a video
 * holds, nothing changes.
 */
export function togglePick<T extends BoxFile>(picked: readonly T[], item: T, swap = true): T[] {
  if (picked.some((other) => other.id === item.id)) return picked.filter((other) => other.id !== item.id);
  if (usable([item]).length === 0) return [...picked];
  const same = picked.filter((other) => other.kind === item.kind);
  if (item.kind === "environment") return same.length >= MAX_GROUP_PLACES ? [...picked] : [...picked, item];
  if (same.length > 0 && !swap) return [...picked];
  return [...picked.filter((other) => other.kind !== item.kind), item];
}

export interface BoxReference {
  readonly key: string;
  readonly url: string;
  readonly mediaId?: string;
}

export type BoxStart =
  | { readonly problem: string }
  | {
      readonly person: ChosenPerson;
      readonly idea: OwnIdea;
    };

/** What Send hands over: the picked files, the words, the length, the shape and any reference, or what is still missing. */
export function boxStart(input: {
  readonly wish: string;
  readonly picked: readonly BoxFile[];
  /** The names of the assets the picked places come from. */
  readonly names: readonly string[];
  readonly seconds: number;
  readonly ratio: NonNullable<ChosenPerson["ratio"]>;
  readonly reference: BoxReference | null;
}): BoxStart {
  const wish = input.wish.trim();
  const face = input.picked.find((item) => item.kind === "face");
  if (!face) return { problem: "Pick the person who is in the video." };
  const about = input.names.length > 0 ? `This is about ${input.names.join(" and ")}. ` : "";
  const made = groupVideoStart(face.label, input.picked, `${about}${wish || "Copy the style of the reference video."}`);
  if (!made) return { problem: "Pick at least one photo or video to show." };
  const person: ChosenPerson = { ...made.start, ratio: input.ratio };
  if (wish === "" && !input.reference) return { problem: "Say what the video is about." };
  const idea = { objective: made.idea, seconds: input.seconds };
  if (!input.reference) return { person, idea };
  const { key, url, mediaId } = input.reference;
  return { person, idea: { ...idea, reference: { key, url, ...(mediaId ? { mediaId } : {}) } } };
}
