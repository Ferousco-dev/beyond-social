import { MIN_FOOTAGE_SECONDS, type Shot } from "./long-video.ts";

/** What the form needs to know about a saved asset to say whether it will be used. */
export interface UsableAsset {
  readonly id: string;
  readonly label: string;
  readonly file_kind: string;
}

export interface AssetChoices {
  readonly speakerMode: "single" | "conversation";
  readonly faceAssetId: string;
  readonly voiceAssetId: string;
  readonly productAssetId: string;
  readonly environmentAssetId: string;
}

/**
 * Plain sentences for every picked asset that will not appear in the video.
 * Quiet failures are worse than a refusal: someone who picks a product and a
 * face should hear that only one of them can start the clip.
 */
export function unusedAssetNotes(choices: AssetChoices, assets: readonly UsableAsset[]): string[] {
  const find = (id: string): UsableAsset | undefined => (id === "" ? undefined : assets.find((asset) => asset.id === id));
  const face = find(choices.faceAssetId);
  const product = find(choices.productAssetId);
  const environment = find(choices.environmentAssetId);
  const notes: string[] = [];

  if (choices.speakerMode === "conversation" || (face !== undefined && face.file_kind !== "image" && choices.voiceAssetId !== "")) {
    // A talking video is the face and the recording, nothing else.
    const what = choices.speakerMode === "conversation" ? "a conversation" : "a talking video";
    for (const [asset, noun] of [[product, "product"], [environment, "environment"]] as const) {
      if (asset) notes.push(`The ${noun} "${asset.label}" is not used in ${what}. It is made from the face and the voice recording only.`);
    }
    return notes;
  }

  // Each picture starts its own clip, in order: the face, the product, the environment, then the rest. A place video plays as it is.
  const picked = [face, product, environment].filter((asset): asset is UsableAsset => asset !== undefined);
  for (const asset of picked) {
    const footage = asset === environment && asset.file_kind === "video";
    if (asset.file_kind !== "image" && !footage) notes.push(`"${asset.label}" is a ${asset.file_kind}, and only pictures can be used. It will not appear in the video.`);
  }
  return notes;
}

/**
 * The shots of the video in order, without repeats: one part each when there
 * are several. A start picture that is not among them, such as an attached
 * photo, comes first.
 */
export function videoShots(values: { readonly firstFrameId: string; readonly assetShots: readonly Shot[] }): Shot[] {
  const listed = values.assetShots.some((shot) => shot.mediaId === values.firstFrameId);
  const all = listed || values.firstFrameId === "" ? values.assetShots : [{ mediaId: values.firstFrameId }, ...values.assetShots];
  const seen = new Set<string>();
  return all.filter((shot) => {
    if (shot.mediaId === "" || seen.has(shot.mediaId)) return false;
    seen.add(shot.mediaId);
    return true;
  });
}

/** What the shots need to know about a saved asset. */
export interface ShotAsset {
  readonly id: string;
  readonly media_id: string;
  readonly kind: string;
  readonly file_kind: string;
  readonly label?: string;
}

/** One clip follows the room's first picture and up to this many more. */
export const MAX_ROOM_EXTRAS = 7;

/**
 * The room a place picture shows, from the name it was saved under: the words
 * before the first comma, without a number at the end. "Kitchen, morning" and
 * "Kitchen 2" are the same room. A picture with no name is a room of its own.
 */
export function roomOf(label: string | undefined): string {
  return (label ?? "").split(",")[0]!.replace(/[\s#.-]*\d+\s*$/u, "").trim().toLowerCase();
}

/**
 * The shots the picked assets make, in the order picked. A picture starts its
 * own shot, and a face is marked as the person. Pictures of the same room share
 * one shot. A video of a place plays as it is once its length is known.
 * Anything else makes no shot.
 */
export function pickedShots(ids: readonly string[], assets: readonly ShotAsset[], lengthOf: (mediaId: string) => number | null | undefined): Shot[] {
  const shots: Shot[] = [];
  const rooms = new Map<string, number>();
  for (const id of ids) {
    const asset = id === "" ? undefined : assets.find((candidate) => candidate.id === id);
    if (!asset) continue;
    if (asset.file_kind === "image" && asset.kind === "face") shots.push({ mediaId: asset.media_id, person: true });
    else if (asset.file_kind === "image") {
      const room = asset.kind === "environment" ? roomOf(asset.label) : "";
      const at = room === "" ? undefined : rooms.get(room);
      const first = at === undefined ? undefined : shots[at];
      if (at === undefined || first === undefined) {
        if (room !== "") rooms.set(room, shots.length);
        shots.push({ mediaId: asset.media_id });
      } else if (first.mediaId !== asset.media_id && !(first.also ?? []).includes(asset.media_id) && (first.also ?? []).length < MAX_ROOM_EXTRAS) {
        shots[at] = { ...first, also: [...(first.also ?? []), asset.media_id] };
      }
    } else if (asset.kind === "environment" && asset.file_kind === "video") {
      const seconds = lengthOf(asset.media_id);
      if (typeof seconds === "number") shots.push({ mediaId: asset.media_id, footageSeconds: seconds });
    }
  }
  return shots;
}

/** The other pictures of the room a part shows, sent with the part. Nothing without a picked person to film there. */
export function roomPhotos(shots: readonly Shot[], imageMediaId: string | undefined, personMediaId: string): { placeMediaIds?: string[] } {
  const also = imageMediaId === undefined || personMediaId === "" ? [] : (shots.find((shot) => shot.mediaId === imageMediaId)?.also ?? []);
  return also.length > 0 ? { placeMediaIds: [...also] } : {};
}

/** Place videos that cannot play: too short, or their length could not be read. */
export function footageNotes(videos: readonly { readonly label: string; readonly seconds: number | null }[]): string[] {
  return videos.flatMap((video) =>
    video.seconds === null
      ? [`"${video.label}" could not be read, so it is left out.`]
      : video.seconds < MIN_FOOTAGE_SECONDS
        ? [`"${video.label}" is under ${MIN_FOOTAGE_SECONDS} seconds, so it is left out.`]
        : [],
  );
}

/**
 * The photo of the picked person, sent with every part so they stay in the
 * video. Empty when no person is picked or theirs is not a picture.
 */
export function personPhoto(faceAssetId: string, assets: readonly { readonly id: string; readonly media_id: string; readonly file_kind: string }[]): string {
  if (faceAssetId === "") return "";
  const face = assets.find((asset) => asset.id === faceAssetId);
  return face?.file_kind === "image" ? face.media_id : "";
}

/** The picked person, sent with every clip so they are in all of it, not only where it opens. */
/** The recording that goes with a person's photo: the picked voice's file, and nothing when there is no photo to film from. */
export function personVoice(photo: string, voiceAssetId: string, assets: readonly { readonly id: string; readonly media_id: string; readonly file_kind: string }[]): string {
  if (photo === "" || voiceAssetId === "") return "";
  const voice = assets.find((asset) => asset.id === voiceAssetId);
  return voice && voice.file_kind === "audio" ? voice.media_id : "";
}

export function keptPerson(values: { readonly personMediaId: string }): { personMediaId?: string } {
  return values.personMediaId !== "" ? { personMediaId: values.personMediaId } : {};
}

/** Whether the video copies a reference video's moves: only a picked person's video does, and it costs double. */
export function usesReference(values: { readonly personMediaId: string; readonly referenceMediaId: string }): boolean {
  return values.personMediaId !== "" && values.referenceMediaId !== "";
}

/** The latest point in a reference a part may copy from, as the server allows. */
const LATEST_REFERENCE_START = 600;

/**
 * The stretch of the reference a part copies: a part that starts a third of
 * the way into the video copies from a third of the way into the reference.
 */
export function referenceFor(
  values: { readonly personMediaId: string; readonly referenceMediaId: string; readonly referenceSeconds: number },
  startsAt: number,
  totalSeconds: number,
): { referenceMediaId?: string; referenceStart?: number } {
  if (!usesReference(values)) return {};
  const scaled = values.referenceSeconds > 0 && totalSeconds > 0 ? (startsAt * values.referenceSeconds) / totalSeconds : startsAt;
  const start = Math.min(LATEST_REFERENCE_START, Math.max(0, Math.round(scaled * 10) / 10));
  return start > 0 ? { referenceMediaId: values.referenceMediaId, referenceStart: start } : { referenceMediaId: values.referenceMediaId };
}

/** Gives each AI part of a picked person the stretch of the reference that matches where it sits in the video. */
export function withReference<Part extends { readonly seconds: number; readonly state: string; readonly personMediaId?: string }>(
  values: { readonly personMediaId: string; readonly referenceMediaId: string; readonly referenceSeconds: number },
  parts: readonly Part[],
): (Part & { referenceMediaId?: string; referenceStart?: number })[] {
  if (!usesReference(values)) return [...parts];
  const total = parts.reduce((sum, part) => sum + part.seconds, 0);
  let startsAt = 0;
  return parts.map((part) => {
    const at = startsAt;
    startsAt += part.seconds;
    return part.state === "pending" && part.personMediaId ? { ...part, ...referenceFor(values, at, total) } : part;
  });
}

/** The picked person's recording, sent with the parts they speak in. It means nothing without the person. */
export function keptVoice(values: { readonly personMediaId: string; readonly personVoiceMediaId: string }, spoken: boolean): { personVoiceMediaId?: string } {
  return spoken && values.personMediaId !== "" && values.personVoiceMediaId !== "" ? { personVoiceMediaId: values.personVoiceMediaId } : {};
}

/** A video made from a pasted link shows the short copy form: while the video is watched, and after, once it can be copied. */
export function isCopying(watching: boolean, values: { readonly referenceMediaId: string }): boolean {
  return watching || values.referenceMediaId !== "";
}
