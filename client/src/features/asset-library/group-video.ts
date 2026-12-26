import { roomOf } from "../generate-form/asset-use.ts";
import { type AssetKind } from "./types.ts";

/** What a group's video is started from: the person, their voice and the places, as asset ids. */
export interface GroupVideoStart {
  readonly face: string;
  readonly voice?: string;
  readonly places: readonly string[];
  readonly name: string;
}

interface GroupAsset {
  readonly id: string;
  readonly kind: AssetKind;
  readonly label: string;
  readonly file_kind: string;
  readonly consent_at: string | null;
}

/** A video shows the person once and then each place, and holds this many shots in all. */
export const MAX_GROUP_PLACES = 11;
export const MAX_WISH = 1200;

const isFace = (asset: GroupAsset): boolean => asset.kind === "face" && asset.file_kind === "image" && asset.consent_at !== null;
const isVoice = (asset: GroupAsset): boolean => asset.kind === "voice" && asset.file_kind === "audio" && asset.consent_at !== null;
const isPlace = (asset: GroupAsset): boolean => asset.kind === "environment" && (asset.file_kind === "image" || asset.file_kind === "video");

/** The files of an asset a video can be made from: a face and a voice with consent, and pictures or videos of a place. */
export function usable<T extends GroupAsset>(items: readonly T[]): T[] {
  return items.filter((item) => isFace(item) || isVoice(item) || isPlace(item));
}

/**
 * What a person may leave out of a video of their group: the voice recordings
 * and the places. The face is not here, since the video is of that person.
 */
export function groupChoices<T extends GroupAsset>(items: readonly T[]): T[] {
  return items.filter((item) => isVoice(item) || isPlace(item));
}

/** Photos can start a video on their own. Whoever has no person saved is asked for one where the video is made. */
export function startsVideo(items: readonly GroupAsset[]): boolean {
  return items.some(isPlace);
}

/** What a group still needs before a video can be made from it: a face first, then a place, then nothing. */
export function groupNeeds(items: readonly GroupAsset[]): "face" | "environment" | null {
  if (!items.some(isFace)) return "face";
  if (!items.some(isPlace)) return "environment";
  return null;
}

/**
 * Everything a video of this group starts from, and the idea the AI plans it
 * from: what the person asked for, then every place by the name it was saved
 * under, in order. Null while the group is missing a face or a place.
 */
export function groupVideoStart(name: string, items: readonly GroupAsset[], wish: string): { readonly start: GroupVideoStart; readonly idea: string } | null {
  const face = items.find(isFace);
  const places = items.filter(isPlace).slice(0, MAX_GROUP_PLACES);
  const asked = wish.trim().slice(0, MAX_WISH);
  if (!face || places.length === 0 || asked === "") return null;
  const voice = items.find(isVoice);
  const rooms = new Set<string>();
  const shown = places.filter((place) => {
    const room = place.file_kind === "image" ? roomOf(place.label) : "";
    if (room === "") return true;
    if (rooms.has(room)) return false;
    rooms.add(room);
    return true;
  });
  const named = shown.map((place, index) => `${index + 1}. ${place.label.trim() || "A place"}`).join("; ");
  return {
    start: { face: face.id, ...(voice ? { voice: voice.id } : {}), places: places.map((place) => place.id), name },
    idea: `${asked}\n\nShow each of these places in this order, with the person explaining it: ${named}.`,
  };
}
