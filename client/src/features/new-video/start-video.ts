import { referenceOf } from "../asset-library/cards.ts";
import { groupVideoStart, MAX_GROUP_PLACES, usable } from "../asset-library/group-video.ts";
import type { AssetKind, SavedReference } from "../asset-library/types.ts";
import type { ChosenPerson, OwnIdea } from "./handoff.ts";

export const BOX_LENGTHS = [15, 30, 60, 90, 120, 180] as const;
export const LONGEST = 180;
/** Every length on the slider: each second while the video is short, then every five. */
export const LENGTH_STOPS: readonly number[] = [...Array.from({ length: 15 }, (_, index) => index + 5), ...Array.from({ length: 33 }, (_, index) => 20 + index * 5)];
/** The stop on the slider nearest to a length. */
export function stopFor(seconds: number): number {
  return LENGTH_STOPS.reduce((best, length, index) => (Math.abs(length - seconds) < Math.abs((LENGTH_STOPS[best] ?? 0) - seconds) ? index : best), 0);
}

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

/**
 * The person and voice of a video are those of the asset it starts with. When
 * another asset takes that place its own come with it, and one with no voice
 * brings none. A choice made inside the asset is kept.
 */
export function followAsset<T extends BoxFile>(before: readonly T[], after: readonly T[], cards: readonly { readonly items: readonly T[] }[]): T[] {
  const leadOf = (picked: readonly T[]) => {
    const place = picked.find((item) => item.kind === "environment");
    return place && cards.find((card) => card.items.some((item) => item.id === place.id));
  };
  const lead = leadOf(after);
  if (!lead || lead === leadOf(before)) return [...after];
  const cast = wholeAsset(lead.items).filter((item) => item.kind !== "environment");
  const kept = after.filter((item) => item.kind === "environment" || lead.items.some((other) => other.id === item.id));
  const next = [...kept, ...cast.filter((item) => !kept.some((other) => other.kind === item.kind))];
  const person = next.some((item) => item.kind === "face") ? undefined : after.find((item) => item.kind === "face");
  if (!person) return next;
  const voice = next.some((item) => item.kind === "voice") ? undefined : after.find((item) => item.kind === "voice");
  return [...next, person, ...(voice ? [voice] : [])];
}

/** Everyone saved who can be in a video, whichever asset they are in, or none. */
export function peopleIn<T extends BoxFile>(files: readonly T[]): T[] {
  return usable(files).filter((item) => item.kind === "face");
}

/** Puts a person in the video. They bring the voice saved with them unless the video has one. */
export function withPerson<T extends BoxFile & { readonly group_id?: string | null }>(picked: readonly T[], person: T, files: readonly T[]): T[] {
  const others = picked.filter((item) => item.kind !== "face");
  const voice = others.some((item) => item.kind === "voice") || !person.group_id ? undefined : usable(files).find((item) => item.kind === "voice" && item.group_id === person.group_id);
  return [...others, person, ...(voice ? [voice] : [])];
}

/** An asset with nobody in it is shown by the only person saved. With more than one, they are asked who. */
export function withOnlyPerson<T extends BoxFile & { readonly group_id?: string | null }>(picked: readonly T[], files: readonly T[]): T[] {
  const [person, ...rest] = peopleIn(files);
  if (!person || rest.length > 0 || picked.some((item) => item.kind === "face")) return [...picked];
  return withPerson(picked, person, files);
}

/**
 * The reference saved on the asset a video starts with. None when a picked
 * video of a place plays as it was filmed, since nothing is left to move.
 */
export function assetReference(picked: readonly BoxFile[], cards: readonly { readonly group: { readonly id: string }; readonly items: readonly BoxFile[] }[], groups: Parameters<typeof referenceOf>[0]): SavedReference | null {
  const places = picked.filter((item) => item.kind === "environment");
  const lead = cards.find((card) => card.items.some((item) => item.id === places[0]?.id));
  if (!lead || places.some((place) => place.file_kind === "video")) return null;
  return referenceOf(groups, lead.group.id)?.reference ?? null;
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
  /** The length picked, or null to have it chosen. */
  readonly seconds: number | null;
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
  const idea = { objective: made.idea, ...(input.seconds === null ? {} : { seconds: input.seconds }) };
  if (!input.reference) return { person, idea };
  const { key, url, mediaId } = input.reference;
  return { person, idea: { ...idea, reference: { key, url, ...(mediaId ? { mediaId } : {}) } } };
}

/** Whether the video carries on by itself once the setup pages are saved: only for someone who had pressed Make video, and only with a property to show. */
export function goesOnAfterSetup(openedBy: string | null, items: readonly { readonly kind: AssetKind }[]): boolean {
  return openedBy === "setup" && items.some((item) => item.kind === "environment");
}
