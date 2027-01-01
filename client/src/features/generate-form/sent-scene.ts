import { type LongPart } from "../studio/core/types.ts";
import { keptPerson, keptVoice, roomAround, roomPhotos, videoShots } from "./asset-use.ts";
import { filmedByOf } from "./camera-kinds.ts";
import { spokenPrompt, wordsOf } from "./long-video.ts";
import { onScreenOf, shotOf, type DraftPart } from "./review-plan.ts";
import { type GenerateFormValues } from "./types.ts";

/** One clip as the server is asked for it. */
export interface SentScene {
  readonly prompt: string;
  readonly seconds: number;
  readonly aspectRatio: "9:16" | "16:9" | "1:1";
  readonly sound: boolean;
  readonly look?: string;
  readonly shots?: { readonly prompt: string; readonly seconds: number }[];
  readonly imageMediaId?: string;
  readonly personMediaId?: string;
  readonly voiceMediaId?: string;
  readonly placeMediaIds?: string[];
  readonly onScreen?: "person" | "place";
  readonly filmedBy?: "self" | "other" | "reference";
  readonly language?: string;
  readonly camera?: string;
  readonly manner?: string;
  readonly referenceMediaId?: string;
  readonly referenceStart?: number;
}

export type ScenePart = Pick<LongPart, "prompt" | "seconds" | "says" | "spoken" | "imageMediaId" | "personMediaId" | "personVoiceMediaId" | "onScreen" | "filmedBy" | "language" | "camera" | "manner" | "referenceMediaId" | "referenceStart"> & {
  readonly placeMediaIds?: readonly string[];
  readonly shots?: readonly { readonly prompt: string; readonly seconds: number }[];
};

type SceneValues = Pick<GenerateFormValues, "aspectRatio" | "firstFrameId">;
type CheckedValues = SceneValues & Pick<GenerateFormValues, "assetShots" | "personMediaId" | "personVoiceMediaId" | "continuity"> & Partial<Pick<GenerateFormValues, "referenceMediaId" | "camera" | "language">>;

/** What is on camera and where, the same for every part. */
export function lookOf(values: Pick<GenerateFormValues, "continuity">): { look?: string } {
  const look = values.continuity.trim().slice(0, 300);
  return look === "" ? {} : { look };
}

/** What a part asks the server for. The page that shows a clip and the button that makes it both read it here. */
export function sceneFor(part: ScenePart, values: SceneValues, sound: boolean, shared: { look?: string }): SentScene {
  const says = part.says ?? "";
  const filmedSpeaking = part.spoken === true && says !== "";
  const image = part.imageMediaId || values.firstFrameId;
  return {
    ...shared,
    prompt: filmedSpeaking ? spokenPrompt(part.prompt, says) : part.prompt,
    seconds: part.seconds,
    aspectRatio: values.aspectRatio,
    sound: filmedSpeaking || sound,
    ...(part.shots && !filmedSpeaking ? { shots: [...part.shots] } : {}),
    ...(image ? { imageMediaId: image } : {}),
    ...(part.personMediaId ? { personMediaId: part.personMediaId } : {}),
    ...(filmedSpeaking && part.personVoiceMediaId ? { voiceMediaId: part.personVoiceMediaId } : {}),
    ...(part.personMediaId && part.placeMediaIds ? { placeMediaIds: [...part.placeMediaIds] } : {}),
    ...(part.personMediaId && part.onScreen ? { onScreen: part.onScreen } : {}),
    ...(part.personMediaId && part.filmedBy ? { filmedBy: part.filmedBy } : {}),
    ...(part.language && says !== "" ? { language: part.language } : {}),
    ...(part.personMediaId && part.camera ? { camera: part.camera } : {}),
    ...(part.personMediaId && part.manner ? { manner: part.manner } : {}),
    ...(part.referenceMediaId ? { referenceMediaId: part.referenceMediaId, referenceStart: part.referenceStart ?? 0 } : {}),
  };
}

/** The short piece of the reference a line follows: only where a person is seen moving. */
function movesLike(values: CheckedValues, line: DraftPart): Pick<LongPart, "referenceMediaId" | "referenceStart"> {
  if (!values.referenceMediaId || line.copyFrom === undefined || onScreenOf(line, values.personMediaId) !== "person") return {};
  return { referenceMediaId: values.referenceMediaId, referenceStart: line.copyFrom };
}

/** Every line the person is seen in is filmed the same way, as picked or else as the reference is, so the phone never changes hands part way. */
function filmedIn(values: CheckedValues, line: DraftPart): Pick<LongPart, "filmedBy"> {
  const filmedBy = filmedByOf(values.camera) ?? line.filmedLike;
  return filmedBy && onScreenOf(line, values.personMediaId) === "person" ? { filmedBy } : {};
}

/**
 * How the line is filmed: the person's own words, or else the reference's own
 * angle, so ours never pulls a low or wide shot back to eye level. Picking who
 * films gives up the reference's angle where that person is seen.
 */
function inTheirWords(values: CheckedValues, line: DraftPart): Pick<LongPart, "camera" | "manner"> {
  const picked = filmedByOf(values.camera) !== undefined && onScreenOf(line, values.personMediaId) === "person";
  const camera = line.camera?.trim() || (picked ? "" : line.likeCamera?.trim());
  const manner = line.manner?.trim();
  return { ...(camera ? { camera } : {}), ...(manner && onScreenOf(line, values.personMediaId) === "person" ? { manner } : {}) };
}

/** The parts of a checked video: each line's own shot, words and pictures, with nothing added. */
export function checkedLongParts(values: CheckedValues, lines: readonly DraftPart[], keyFor: (index: number) => string): LongPart[] {
  const shots = videoShots(values);
  const pictures = lines.map((line) => line.mediaId);
  return lines.map((line, index) => ({
    key: keyFor(index),
    prompt: shotOf(line),
    seconds: line.seconds,
    state: "pending" as const,
    ...wordsOf(line),
    ...keptPerson(values),
    ...keptVoice(values, line.says.trim() !== ""),
    onScreen: onScreenOf(line, values.personMediaId),
    ...filmedIn(values, line),
    ...(values.language?.trim() ? { language: values.language.trim().slice(0, 40) } : {}),
    ...inTheirWords(values, line),
    ...movesLike(values, line),
    ...(line.mediaId === undefined ? {} : { imageMediaId: line.mediaId }),
    ...roomPhotos(shots, line.mediaId, values.personMediaId),
    ...roomAround(pictures, index, shots, values.personMediaId),
  }));
}

/** What each line on the check page will ask for when the video is made. */
export function checkedScenes(values: CheckedValues, lines: readonly DraftPart[], sound: boolean): SentScene[] {
  return checkedLongParts(values, lines, String).map((part) => sceneFor(part, values, sound, lookOf(values)));
}
