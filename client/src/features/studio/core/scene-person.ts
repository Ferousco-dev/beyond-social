import { type Project } from "./types.ts";

/** A picture a new scene can start from, so the same person appears. */
export interface PersonChoice {
  readonly mediaId: string;
  readonly label: string;
}

/** What a chat scene is sent so it matches the video: who is on camera, how they look, and the frame shape. */
export interface SceneLook {
  readonly imageMediaId?: string;
  readonly look?: string;
  readonly aspectRatio?: "9:16" | "16:9" | "1:1";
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
): SceneLook {
  const generation = project?.generation;
  const own = videoPersonImage(project);
  const samePerson = pickedMediaId === "" || pickedMediaId === own;
  const look = generation?.look?.trim();
  return {
    ...(pickedMediaId !== "" ? { imageMediaId: pickedMediaId } : {}),
    ...(samePerson && look ? { look } : {}),
    ...(generation?.aspectRatio ? { aspectRatio: generation.aspectRatio } : {}),
  };
}
