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

type Filed = BoxFile & { readonly group_id?: string | null };

/** Two or more people with two or more voices: nothing saved says whose voice is whose. */
function unsure<T extends Filed>(files: readonly T[]): boolean {
  const ready = usable(files);
  return ready.filter((item) => item.kind === "face").length > 1 && ready.filter((item) => item.kind === "voice").length > 1;
}

/** The voice saved with a person: the one filed with them, else the only one there is. Never a guess between people. */
function voiceOf<T extends Filed>(person: T, files: readonly T[]): T | undefined {
  if (unsure(files)) return undefined;
  const voices = usable(files).filter((item) => item.kind === "voice");
  return voices.find((item) => (item.group_id ?? null) === (person.group_id ?? null)) ?? (voices.length === 1 ? voices[0] : undefined);
}

/**
 * Puts a person in the video. They bring the voice saved with them unless the
 * video has one. When they take another person's place and it is not known
 * whose voice is whose, the voice leaves with the person it came with.
 */
export function withPerson<T extends Filed>(picked: readonly T[], person: T, files: readonly T[]): T[] {
  const before = picked.find((item) => item.kind === "face");
  const swapped = before !== undefined && before.id !== person.id && unsure(files);
  const others = picked.filter((item) => item.kind !== "face" && !(swapped && item.kind === "voice"));
  const voice = others.some((item) => item.kind === "voice") ? undefined : voiceOf(person, files);
  return [...others, person, ...(voice ? [voice] : [])];
}

/**
 * Puts a saved photo or voice in the video, in place of the one there. A
 * person brings their own voice only when the video has none, and a picked
 * voice never changes who is in it.
 */
export function withSaved<T extends Filed>(picked: readonly T[], asset: T, files: readonly T[]): T[] {
  if (usable([asset]).length === 0) return [...picked];
  if (asset.kind === "face") return withPerson(picked, asset, files);
  if (asset.kind !== "voice") return [...picked];
  return [...picked.filter((item) => item.kind !== "voice"), asset];
}

/** The person already in a video gets the voice saved with them, when it has none. */
export function withSavedVoice<T extends Filed>(picked: readonly T[], files: readonly T[]): T[] {
  const person = picked.find((item) => item.kind === "face");
  const voice = person && !picked.some((item) => item.kind === "voice") ? voiceOf(person, files) : undefined;
  return voice ? [...picked, voice] : [...picked];
}

export const UNSORTED_ID = "unsorted";

interface Offered<G, T> {
  readonly group: G;
  readonly items: readonly T[];
}

/**
 * What a video can be made from: every asset with a photo or video to show,
 * and one more for the photos no asset holds. An empty asset is left out, so
 * nothing is offered that cannot be ticked, and nothing saved is out of reach.
 */
export function offered<G extends { readonly id: string }, T extends Filed>(cards: readonly Offered<G, T>[], files: readonly T[], unsorted: G): Offered<G, T>[] {
  const shows = (items: readonly T[]): boolean => usable(items).some((item) => item.kind === "environment");
  const held = new Set(cards.flatMap((card) => card.items.map((item) => item.id)));
  const loose = files.filter((file) => file.kind === "environment" && !held.has(file.id));
  return [...cards.filter((card) => shows(card.items)), ...(shows(loose) ? [{ group: unsorted, items: loose }] : [])];
}

/** The asset a video starts with: the one asked for, else the only one there is. */
export function startCard<G extends { readonly id: string }, T>(cards: readonly Offered<G, T>[], asked: string | null): Offered<G, T> | undefined {
  const named = cards.filter((card) => card.group.id !== UNSORTED_ID);
  return cards.find((card) => card.group.id === asked) ?? (named.length === 1 ? named[0] : named.length === 0 && cards.length === 1 ? cards[0] : undefined);
}

/** An asset with nobody in it is shown by the only person saved. With more than one, they are asked who. */
export function withOnlyPerson<T extends Filed>(picked: readonly T[], files: readonly T[]): T[] {
  const [person, ...rest] = peopleIn(files);
  if (!person || rest.length > 0 || picked.some((item) => item.kind === "face")) return [...picked];
  return withPerson(picked, person, files);
}

/**
 * What the box ticks by itself from an asset. With several people and several
 * voices saved it ticks only the places, and the person is asked who.
 */
export function filledFrom<T extends Filed>(items: readonly T[], files: readonly T[]): T[] {
  const whole = wholeAsset(items);
  return withSavedVoice(withOnlyPerson(unsure(files) ? whole.filter((item) => item.kind === "environment") : whole, files), files);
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
