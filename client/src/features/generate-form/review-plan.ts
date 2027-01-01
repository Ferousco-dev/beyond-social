import { wordsIn } from "./words-in.ts";
/** One short cut inside a part, as the planner wrote it. */
export interface DraftCut {
  readonly shows: string;
  readonly seconds: number;
}

/** One part of the video as it is shown for review: what is seen, what is said, and its cuts. */
export interface DraftPart {
  readonly seconds: number;
  readonly shows: string;
  readonly says: string;
  readonly talk: boolean;
  readonly cuts?: readonly DraftCut[];
  /** The picture this part starts from, once the person has seen the plan with its pictures. */
  readonly mediaId?: string;
  /** Where in the reference video this part's camera move was seen, in seconds. A short stick figure piece from here is sent for the movement when a person is seen. */
  readonly copyFrom?: number;
  /** The person is filmed inside the place in this part's picture. */
  readonly inRoom?: boolean;
  /** Who films the reference this part copies: the person there, or someone else. */
  readonly filmedLike?: "self" | "reference";
  /** How the reference films this part: how far, how high and how it moves. Used until the person types a camera of their own or picks who films. */
  readonly likeCamera?: string;
  /** How this part is filmed and how the person talks in it, in the words the person typed. Absent keeps ours. */
  readonly camera?: string;
  readonly manner?: string;
}

/** The same limits the server holds a plan to (server/internal/scenes and longplan). */
const WORDS_PER_SECOND = 2.5;
const TO_CAMERA_WORDS_PER_SECOND = 2;
const SPARE_WORDS = 2;
export const MAX_CUT_CHARS = 240;
export const MAX_SHOWS_CHARS = 600;
export const MAX_SAYS_CHARS = 400;
export const MAX_WAY_CHARS = 400;

/** What a part shows when the person left its shot empty. */
const PLAIN_SHOT = "The camera moves slowly across the picture.";

/** What happens in a checked part, as one line: it is sent to the video model exactly as it was read. */
export function shotOf(part: Pick<DraftPart, "shows">): string {
  return part.shows.trim().replace(/\s+/gu, " ") || PLAIN_SHOT;
}

/** A part shows the person on their own photo, or filmed inside its room. Any other picture is shown as it is, with their voice over it. */
export function onScreenOf(part: Pick<DraftPart, "mediaId" | "inRoom">, personMediaId: string): "person" | "place" {
  return part.mediaId === personMediaId || part.inRoom === true ? "person" : "place";
}

/** The most words that can be said in this many seconds. */
export function maxWords(seconds: number, toCamera = false): number {
  return Math.floor(seconds * (toCamera ? TO_CAMERA_WORDS_PER_SECOND : WORDS_PER_SECOND)) + SPARE_WORDS;
}

function change(parts: readonly DraftPart[], index: number, edit: (part: DraftPart) => DraftPart): DraftPart[] {
  return parts.map((part, i) => (i === index ? edit(part) : part));
}

export function editShows(parts: readonly DraftPart[], part: number, shows: string): DraftPart[] {
  return change(parts, part, (old) => ({ ...old, shows }));
}

export function editSays(parts: readonly DraftPart[], part: number, says: string): DraftPart[] {
  return change(parts, part, (old) => ({ ...old, says }));
}

export function editCut(parts: readonly DraftPart[], part: number, cut: number, shows: string): DraftPart[] {
  return change(parts, part, (old) => ({ ...old, cuts: old.cuts?.map((before, i) => (i === cut ? { ...before, shows } : before)) }));
}

const count = wordsIn;
const length = (text: string): number => Array.from(text.trim()).length;

/** What must be fixed before the video can be made, in plain words; null when the plan is sound. */
export function planProblem(parts: readonly DraftPart[]): string | null {
  for (const [index, part] of parts.entries()) {
    const name = `Part ${index + 1}`;
    if (length(part.shows) === 0 || part.cuts?.some((cut) => length(cut.shows) === 0)) return `${name} has an empty shot. Say what it shows.`;
    if (length(part.shows) > MAX_SHOWS_CHARS || part.cuts?.some((cut) => length(cut.shows) > MAX_CUT_CHARS)) return `${name} has a shot that is too long. Shorten it.`;
    const most = maxWords(part.seconds, part.talk);
    if (length(part.says) > MAX_SAYS_CHARS || count(part.says) > most) {
      return `${name} has too many words for ${part.seconds} seconds. Keep it to ${most}.`;
    }
  }
  return null;
}

/** What the review needs to know about a saved cast member. */
export interface CastChoice {
  readonly id: string;
  readonly name: string;
  readonly look: string;
  readonly aspect_ratio: string;
  readonly scene_url: string;
  readonly portrait_url: string;
}

/**
 * The cast a video of this shape can reuse: saved with a close-up of the face,
 * and drawn in the same shape. Anything else would be drawn again as someone new.
 */
export function castChoices<T extends CastChoice>(cast: readonly T[], aspectRatio: string): T[] {
  return cast.filter((member) => member.portrait_url !== "" && member.aspect_ratio === aspectRatio);
}

/** The cast member this video will show: the one whose look it uses, word for word. */
export function chosenCast<T extends CastChoice>(cast: readonly T[], look: string, aspectRatio: string): T | null {
  return castChoices(cast, aspectRatio).find((member) => member.look.trim() === look.trim()) ?? null;
}
