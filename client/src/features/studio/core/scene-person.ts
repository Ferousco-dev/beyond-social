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
  readonly filmedBy?: "self" | "other";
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

type Part = NonNullable<NonNullable<Project["generation"]>["parts"]>[number];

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
  };
}
