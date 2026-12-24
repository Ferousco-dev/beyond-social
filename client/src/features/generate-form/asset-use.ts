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

/** The picked person's recording, sent with the parts they speak in. It means nothing without the person. */
export function keptVoice(values: { readonly personMediaId: string; readonly personVoiceMediaId: string }, spoken: boolean): { personVoiceMediaId?: string } {
  return spoken && values.personMediaId !== "" && values.personVoiceMediaId !== "" ? { personVoiceMediaId: values.personVoiceMediaId } : {};
}
