import { type Project } from "./types.ts";

/** A picture a new scene can start from, so the same person appears. */
export interface PersonChoice {
  readonly mediaId: string;
  readonly label: string;
}

/** What a chat scene is sent so it matches the video: who is on camera, how they look, and the frame shape. */
export interface SceneLook {
  readonly imageMediaId?: string;
  /** The person kept in the scene when it is set in a picture of its own. */
  readonly personMediaId?: string;
  readonly look?: string;
  readonly aspectRatio?: "9:16" | "16:9" | "1:1";
  /** A recording of the person, so the words they say are in their own voice. */
  readonly voiceMediaId?: string;
  /** The person's own pictures of the room the clip shows. */
  readonly placeMediaIds?: readonly string[];
  /** What the clip shows when it was checked before it was made. */
  readonly onScreen?: "person" | "place";
  /** Who held the phone in it, kept when it is made again. */
  readonly filmedBy?: "self" | "other" | "reference";
  /** What the words are said in, the same as in the rest of the video. */
  readonly language?: string;
  /** How it was filmed and how they talked, in the words the person typed for it. */
  readonly camera?: string;
  readonly manner?: string;
}

/** The picture this video was made from: the video's own, or else its first part's. */
export function videoPersonImage(
  project: Project | null | undefined,
): string | undefined {
  const generation = project?.generation;
  if (!generation) return undefined;
  return (
    generation.imageMediaId ??
    generation.parts?.find((part) => part.imageMediaId)?.imageMediaId
  );
}

/**
 * The people a scene can feature, the video's own first, then saved faces,
 * then pictures in this project. Each picture once.
 */
export function personChoices(
  project: Project | null | undefined,
  savedFaces: readonly PersonChoice[],
  projectImages: readonly PersonChoice[],
): PersonChoice[] {
  const own = videoPersonImage(project);
  const all = [
    ...(own ? [{ mediaId: own, label: "Same person as this video" }] : []),
    ...savedFaces,
    ...projectImages,
  ];
  const seen = new Set<string>();
  return all.filter((choice) => {
    if (choice.mediaId === "" || seen.has(choice.mediaId)) return false;
    seen.add(choice.mediaId);
    return true;
  });
}

/** The language this video is spoken in, when it was picked. */
function languageOfVideo(generation: Project["generation"]): { readonly language?: string } {
  const language = generation?.parts?.find((part) => part.language)?.language;
  return language ? { language } : {};
}

/**
 * What to send for the picked person. The video's description of its person
 * goes along unless someone else was picked: then it would describe the wrong face.
 */
export function sceneLook(
  project: Project | null | undefined,
  pickedMediaId: string,
  pictureMediaId = "",
): SceneLook {
  const generation = project?.generation;
  const own = videoPersonImage(project);
  const samePerson = pickedMediaId === "" || pickedMediaId === own;
  const look = generation?.look?.trim();
  const set = pictureMediaId !== "" && pictureMediaId !== pickedMediaId;
  const shown = set ? { imageMediaId: pictureMediaId, ...(pickedMediaId !== "" ? { personMediaId: pickedMediaId } : {}) } : pickedMediaId !== "" ? { imageMediaId: pickedMediaId } : {};
  return {
    ...shown,
    ...(samePerson && look && !set ? { look } : {}),
    ...(generation?.aspectRatio ? { aspectRatio: generation.aspectRatio } : {}),
    ...languageOfVideo(generation),
  };
}

/**
 * The pictures a scene can be set in: saved places first, then pictures in
 * this project. Each picture once.
 */
export function pictureChoices(
  savedPlaces: readonly PersonChoice[],
  projectImages: readonly PersonChoice[],
): PersonChoice[] {
  const seen = new Set<string>();
  return [...savedPlaces, ...projectImages].filter((choice) => {
    if (choice.mediaId === "" || seen.has(choice.mediaId)) return false;
    seen.add(choice.mediaId);
    return true;
  });
}

export type Part = NonNullable<NonNullable<Project["generation"]>["parts"]>[number];

/** The part of the video a clip on the timeline was made as, found by the file it plays. */
export function partBehind(project: Project | null | undefined, itemId: string | undefined): Part | undefined {
  if (!project || !itemId) return undefined;
  const item = project.tracks.flatMap((track) => track.items).find((candidate) => candidate.id === itemId);
  if (!item || item.kind !== "video" || !item.src.startsWith("media:")) return undefined;
  const file = item.src.slice("media:".length);
  return project.generation?.parts?.find((part) => part.mediaId === file);
}

/** Who a clip made again shows unless someone else is picked: the person of that very clip, or else the video's. */
export function remakePerson(project: Project | null | undefined, itemId: string | undefined): string | undefined {
  return partBehind(project, itemId)?.personMediaId ?? videoPersonImage(project);
}

/**
 * What to send when a clip is made again. Left on its own person and with no
 * other picture chosen, it is made from what the first one was: the same face,
 * the same voice and the same pictures of the room. Pick someone else, or
 * another picture, and only that choice is sent: the old voice and room would
 * belong to the wrong person or place.
 */
export function remakeLook(project: Project | null | undefined, itemId: string | undefined, pickedMediaId: string, pictureMediaId = ""): SceneLook {
  const base = sceneLook(project, pickedMediaId, pictureMediaId);
  const part = partBehind(project, itemId);
  if (!part?.personMediaId || pickedMediaId !== part.personMediaId || pictureMediaId !== "") return base;
  const room = part.imageMediaId ?? part.placeMediaIds?.[0];
  return {
    ...base,
    ...(room ? { imageMediaId: room } : {}),
    personMediaId: part.personMediaId,
    ...(part.personVoiceMediaId ? { voiceMediaId: part.personVoiceMediaId } : {}),
    ...(part.placeMediaIds && part.placeMediaIds.length > 0 ? { placeMediaIds: part.placeMediaIds } : {}),
    ...(part.onScreen ? { onScreen: part.onScreen } : {}),
    ...(part.filmedBy ? { filmedBy: part.filmedBy } : {}),
    ...(part.camera ? { camera: part.camera } : {}),
    ...(part.manner ? { manner: part.manner } : {}),
  };
}

interface Saved {
  readonly kind: string;
  readonly file_kind: string;
  readonly media_id: string;
  readonly group_id?: string | null;
  readonly consent_at?: string | null;
}

/** The saved recording of a person: the one kept with their photo, or else the one saved at setup. */
export function savedVoice(assets: readonly Saved[], groups: readonly { readonly id: string; readonly kind: string }[], personMediaId: string): string | undefined {
  const face = assets.find((asset) => asset.media_id === personMediaId && asset.kind === "face");
  if (!face) return undefined;
  const voices = assets.filter((asset) => asset.kind === "voice" && asset.file_kind === "audio" && Boolean(asset.consent_at));
  const setup = groups.find((group) => group.kind === "person")?.id;
  const theirs = voices.find((voice) => Boolean(face.group_id) && voice.group_id === face.group_id);
  return (theirs ?? (face.group_id === setup || !face.group_id ? voices.find((voice) => voice.group_id === setup) : undefined))?.media_id;
}

/** The latest clip in this video where that person is seen, which a new clip of them matches. */
function lastSeen(project: Project | null | undefined, personMediaId: string): Part | undefined {
  return [...(project?.generation?.parts ?? [])].reverse().find((part) => part.personMediaId === personMediaId && part.onScreen !== "place" && part.sourceSeconds === undefined);
}

/** The picture of the place a talking clip is set in unless another is picked. */
export function roomBehind(project: Project | null | undefined, itemId: string | undefined, personMediaId: string): string | undefined {
  const part = partBehind(project, itemId) ?? lastSeen(project, personMediaId);
  const room = part?.imageMediaId ?? part?.placeMediaIds?.[0];
  return room === personMediaId ? undefined : room;
}

/**
 * What to send for a clip in which someone talks. The person is sent as the
 * person and never only as a picture, so they are the one speaking, in their
 * own voice when one is saved, in the same place as before unless another is
 * picked. Without this the clip came back silent, or in a stranger's voice.
 */
export function talkingLook(
  project: Project | null | undefined,
  scene: { readonly replaces?: string; readonly onCamera?: boolean },
  personMediaId: string,
  pictureMediaId: string,
  voiceMediaId: string | undefined,
): SceneLook {
  const base = remakeLook(project, scene.replaces, personMediaId, pictureMediaId);
  if (personMediaId === "") return base;
  const before = partBehind(project, scene.replaces) ?? lastSeen(project, personMediaId);
  const same = before?.personMediaId === personMediaId;
  const place = pictureMediaId || roomBehind(project, scene.replaces, personMediaId);
  const heardOnly = scene.onCamera !== true && before?.onScreen === "place" && place !== undefined && place !== "";
  const voice = (same ? before?.personVoiceMediaId : undefined) ?? voiceMediaId;
  const { camera, manner, filmedBy, placeMediaIds, ...rest } = base;
  const keep = same && (before?.onScreen === "place") === heardOnly;
  return {
    ...rest,
    imageMediaId: place || personMediaId,
    personMediaId,
    ...(placeMediaIds ? { placeMediaIds } : {}),
    ...(voice ? { voiceMediaId: voice } : {}),
    onScreen: heardOnly ? "place" : "person",
    ...(keep && camera ? { camera } : {}),
    ...(keep && !heardOnly && manner ? { manner } : {}),
    ...(!heardOnly && (filmedBy ?? (same ? before?.filmedBy : undefined)) ? { filmedBy: filmedBy ?? before?.filmedBy } : {}),
  };
}
