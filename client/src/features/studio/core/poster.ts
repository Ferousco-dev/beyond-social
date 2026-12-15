import { type Project } from "./types.ts";

/** The clip a project's picture is taken from, and how far into its file. */
export interface PosterSource {
  readonly src: string;
  readonly at: number;
}

/** Half a second in skips a black first frame without leaving the opening shot. */
const INTO_CLIP = 0.5;

/** The first video on the timeline, so the picture matches how the video opens. */
export function posterSource(project: Project): PosterSource | null {
  let first: { src: string; start: number; trimIn: number; duration: number } | null = null;
  for (const track of project.tracks) {
    for (const item of track.items) {
      if (item.kind !== "video") continue;
      if (first === null || item.start < first.start) first = item;
    }
  }
  if (first === null) return null;
  return { src: first.src, at: first.trimIn + Math.min(INTO_CLIP, first.duration / 2) };
}
