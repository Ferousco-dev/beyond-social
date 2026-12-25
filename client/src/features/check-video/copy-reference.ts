/** A reference video that has been watched: how long it is, and how each of its scenes is filmed. */
export interface Copied {
  /** Our stored copy, played beside the lines and never sent to the video model. Absent for YouTube, which gives no file. */
  readonly mediaId?: string;
  readonly seconds: number;
  readonly scenes: readonly { readonly start: number; readonly end: number; readonly moves: string; readonly presenter: string }[];
}

export interface Piece {
  /** Where this piece starts in the reference, in seconds. */
  readonly from: number;
  /** How the camera moves in it, in words. */
  readonly moves: string;
  /** What the person on camera does in it, in words. */
  readonly presenter: string;
}

/** The latest point in a reference the server lets a clip copy from. */
const LATEST = 600;

const tenth = (seconds: number): number => Math.round(seconds * 10) / 10;

/** How long a watched video is. When that was not read, where its last scene ends. */
export function lengthOf(seconds: number, scenes: readonly { readonly end: number }[]): number {
  return seconds > 0 ? seconds : Math.max(0, ...scenes.map((scene) => scene.end));
}

/** Where a piece really starts in a video this long: moved back when it would run past the end, as the server does. */
export function startWithin(from: number, seconds: number, duration: number): number {
  return Number.isFinite(duration) ? Math.max(0, Math.min(from, duration - seconds)) : from;
}

/**
 * The piece of the reference each line copies. A line a third of the way into
 * the video copies the scene a third of the way into the reference, from where
 * that scene starts, so a piece does not open half way through a cut.
 */
export function piecesOf(copied: Copied, lengths: readonly number[]): Piece[] {
  const total = lengths.reduce((sum, seconds) => sum + seconds, 0);
  const scale = copied.seconds > 0 && total > 0 ? copied.seconds / total : 1;
  let startsAt = 0;
  return lengths.map((seconds) => {
    const middle = (startsAt + seconds / 2) * scale;
    const start = startsAt * scale;
    startsAt += seconds;
    const scene = copied.scenes.find((item) => item.end > item.start && middle >= item.start && middle < item.end);
    const last = copied.seconds > 0 ? Math.max(0, copied.seconds - seconds) : LATEST;
    return { from: tenth(Math.min(scene?.start ?? start, last, LATEST)), moves: scene?.moves ?? "", presenter: scene?.presenter ?? "" };
  });
}

/** What the script writer is told about one line: its picture, then how the reference films that moment. */
export function filmedLike(name: string, piece: Piece | undefined, talking: boolean): string {
  const moves = piece?.moves ? `The camera moves like this: ${piece.moves}.` : "";
  const acts = talking && piece?.presenter ? `The person moves like this: ${piece.presenter}.` : "";
  return [name, moves, acts].filter(Boolean).join(". ").replaceAll("..", ".");
}

/** How a reference is built, for the script to follow. What it says and who is in it stay out. */
export function shapeOf(watched: { readonly hook: string; readonly style: string; readonly pacing: string; readonly scenes: readonly { readonly visual: string }[] }): string {
  const scenes = watched.scenes.map((scene, index) => `${index + 1}. ${scene.visual.trim()}`).join(" ");
  return [
    "Follow the order, pace and style of a reference video. Never use its words, people, places, names, prices or facts.",
    watched.hook.trim() !== "" ? `How it opens: ${watched.hook.trim()}` : "",
    watched.style.trim() !== "" ? `Style: ${watched.style.trim()}` : "",
    watched.pacing.trim() !== "" ? `Pace: ${watched.pacing.trim()}` : "",
    scenes !== "" ? `Scenes: ${scenes}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
