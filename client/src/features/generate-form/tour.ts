import { footagePieces, footageSeconds, isFootage, type Shot } from "./long-video.ts";

/**
 * The person talking over their own video of a place: the footage plays whole
 * and untouched, and the person is on it the entire time in a bubble, telling
 * the tour. It replaces two separate parts, a talking clip and then the
 * footage, which never showed the person in the place.
 */
export interface Tour {
  readonly faceMediaId: string;
  readonly footage: readonly Shot[];
  /** How long the video runs: all of the footage. */
  readonly seconds: number;
}

/** The tour these shots make, or null when there is no photo of the person or no footage long enough to play. */
export function tourOf(shots: readonly Shot[]): Tour | null {
  const face = shots.find((shot) => shot.person === true && shot.footageSeconds === undefined);
  const footage = shots.filter(isFootage);
  if (!face || footage.length === 0) return null;
  return { faceMediaId: face.mediaId, footage, seconds: footage.reduce((sum, shot) => sum + footageSeconds(shot), 0) };
}

/** One part of a tour: a piece of the footage, or the person talking over a piece. */
export interface TourPart {
  readonly seconds: number;
  /** The footage for a piece of the video; the person's photo for a talking part. */
  readonly mediaId: string;
  readonly footage: boolean;
  readonly over: boolean;
  readonly sourceSeconds?: number;
  readonly trimIn?: number;
  /** Where a talking part starts, in seconds from the start of the video. */
  readonly overAt?: number;
}

/**
 * The parts of a tour: every piece of footage in order, then one talking part
 * for each piece, starting where that piece starts. No clip is made of the
 * person alone, and no picture is redrawn.
 */
export function tourParts(tour: Tour): TourPart[] {
  const base: TourPart[] = tour.footage.flatMap((shot) =>
    footagePieces(footageSeconds(shot)).map((piece) => ({
      seconds: piece.seconds,
      mediaId: shot.mediaId,
      footage: true,
      over: false,
      sourceSeconds: shot.footageSeconds ?? piece.seconds,
      trimIn: piece.trimIn,
    })),
  );
  let at = 0;
  const over: TourPart[] = base.map((piece) => {
    const part = { seconds: piece.seconds, mediaId: tour.faceMediaId, footage: false, over: true, overAt: at };
    at += piece.seconds;
    return part;
  });
  return [...base, ...over];
}

/** What the form tells the person: how they and the place are combined, and which picks are left out. */
export function tourNote(tour: Tour, labels: { readonly person: string; readonly unused: readonly string[] }): string[] {
  const who = labels.person.trim() === "" ? "The person" : labels.person.trim();
  return [
    `${who} talks in a round bubble over your own video for all ${tour.seconds} seconds.`,
    ...labels.unused.map((label) => `"${label}" is not used when the person talks over your own video.`),
  ];
}

/** A stretch of a watched video: when it runs and what is seen. */
export interface WatchedScene {
  readonly start: number;
  readonly end: number;
  readonly visual: string;
}

/** What the footage shows during each talking part, so the words can follow the rooms. "" where nothing is known. */
export function roomsFor(scenes: readonly WatchedScene[], parts: readonly { readonly overAt: number; readonly seconds: number }[]): string[] {
  return parts.map((part) =>
    scenes
      .filter((scene) => scene.visual.trim() !== "" && scene.end > part.overAt && scene.start < part.overAt + part.seconds)
      .map((scene) => scene.visual.trim().replace(/[.\s]+$/u, ""))
      .join(". "),
  );
}

/** How many words a presenter says in a second at a pace the lips can follow. */
const WORDS_A_SECOND = 2;

function lastWhere(words: readonly string[], ending: RegExp): number {
  return words.reduce((last, word, index) => (ending.test(word) ? index : last), -1);
}

/**
 * The words that can be said in the time, ending where a sentence ends, or a
 * phrase when no sentence fits. Nobody is left stopping halfway through a
 * thought: when not even a phrase fits, nothing is said.
 */
export function fitWords(text: string, seconds: number): string {
  const words = text.trim().split(/\s+/u).filter((word) => word !== "");
  const most = Math.max(1, Math.floor(seconds * WORDS_A_SECOND));
  if (words.length <= most) return words.join(" ");
  const heard = words.slice(0, most);
  const sentence = lastWhere(heard, /[.!?]["')\]]*$/u);
  if (sentence >= 0) return heard.slice(0, sentence + 1).join(" ");
  const phrase = lastWhere(heard, /[,;:]$/u);
  return phrase < 1 ? "" : `${heard.slice(0, phrase + 1).join(" ").replace(/[,;:]$/u, "")}.`;
}
