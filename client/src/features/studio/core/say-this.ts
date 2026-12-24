import { bubbleOf } from "./bubble.ts";
import { endOf, fail, locate, ok } from "./find.ts";
import { type Item, type Project, type Result } from "./types.ts";

/** A clip shorter than this cannot be made again, and one longer is made as this many seconds. */
export const SHORTEST_REMAKE = 3;
export const LONGEST_REMAKE = 15;

/** What to make so the person says the words now written in the captions. */
export interface SayRequest {
  readonly prompt: string;
  readonly seconds: number;
  /** The clip the new one takes the place of. */
  readonly replaces: string;
  /** The words are heard, so the clip is made with sound. */
  readonly sound: true;
}

const shared = (a: Item, b: Item): number => Math.min(endOf(a), endOf(b)) - Math.max(a.start, b.start);

/** The clip filling the frame while most of this caption is on screen. */
function clipUnder(project: Project, caption: Item): Item | null {
  const clips = project.tracks.flatMap((track) => track.items.filter((item) => item.kind === "video" && !bubbleOf(track, item)));
  const best = clips.reduce<Item | null>((most, clip) => (shared(clip, caption) > (most ? shared(most, caption) : 0) ? clip : most), null);
  return best;
}

/**
 * The clip under a caption, made again saying every caption over it, in order.
 * A clip is spoken in one go, so changing one caption means saying them all
 * again; the others keep their words.
 */
export function sayRequest(project: Project, captionId: string): Result<SayRequest> {
  const caption = locate(project, captionId)?.item;
  if (!caption || caption.kind !== "caption") return fail("Pick a caption to say.");
  const clip = clipUnder(project, caption);
  if (!clip) return fail("There is no clip under this caption to make again.");
  if (clip.duration < SHORTEST_REMAKE) return fail("That clip is under 3 seconds, too short to make again.");
  const words = project.tracks
    .flatMap((track) => track.items)
    .filter((item) => item.kind === "caption" && clipUnder(project, item)?.id === clip.id)
    .sort((a, b) => a.start - b.start)
    .map((item) => (item.kind === "caption" ? item.text.trim() : ""))
    .filter((text) => text !== "")
    .join(" ");
  if (words === "") return fail("Write the words to say first.");
  return ok({ prompt: `The person looks into the camera and talks.\nSays: ${words}`, seconds: Math.min(LONGEST_REMAKE, Math.floor(clip.duration)), replaces: clip.id, sound: true });
}
