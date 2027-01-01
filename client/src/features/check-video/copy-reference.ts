import { MAX_WAY_CHARS } from "../generate-form/review-plan.ts";

/** A reference video that has been watched: how long it is, and how each of its scenes is filmed. */
export interface Copied {
  /** Our stored copy, played beside the lines. Only short, blurred pieces of it are sent, for the movement. Absent for YouTube, which gives no file. */
  readonly mediaId?: string;
  readonly seconds: number;
  /** Who films it: the person themselves, or someone else. Absent when nobody is seen. */
  readonly filmedLike?: "self" | "reference";
  /** How it feels: the energy, the camera and how the person carries themselves. Absent on videos saved before it was kept. */
  readonly vibe?: string;
  readonly scenes: readonly { readonly start: number; readonly end: number; readonly moves: string; readonly presenter: string; readonly filmIt?: string }[];
}

export interface Piece {
  /** Where this piece starts in the reference, in seconds. */
  readonly from: number;
  /** How the camera moves in it, in words. */
  readonly moves: string;
  /** What the person on camera does in it, in words. */
  readonly presenter: string;
  /** How to film it again, as an order. Absent or empty when it was not read. */
  readonly filmIt?: string;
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

/** How many times a video this long plays through the reference's cuts: once, or more when it is much longer, so it keeps the pace instead of slowing it down. */
export function playsOf(copied: Copied, total: number): number {
  return copied.seconds > 0 ? Math.max(1, Math.round(total / copied.seconds)) : 1;
}

/**
 * The piece of the reference each line copies. A line a third of the way into
 * the video copies the scene a third of the way into the reference, from where
 * that scene starts, so a piece does not open half way through a cut.
 */
export function piecesOf(copied: Copied, lengths: readonly number[]): Piece[] {
  const total = lengths.reduce((sum, seconds) => sum + seconds, 0);
  const scale = copied.seconds > 0 && total > 0 ? (copied.seconds * playsOf(copied, total)) / total : 1;
  const within = (at: number): number => (copied.seconds > 0 ? at % copied.seconds : at);
  let startsAt = 0;
  return lengths.map((seconds) => {
    const middle = within((startsAt + seconds / 2) * scale);
    const start = within(startsAt * scale);
    startsAt += seconds;
    const scene = copied.scenes.find((item) => item.end > item.start && middle >= item.start && middle < item.end);
    const last = copied.seconds > 0 ? Math.max(0, copied.seconds - seconds) : LATEST;
    return { from: tenth(Math.min(scene?.start ?? start, last, LATEST)), moves: scene?.moves ?? "", presenter: scene?.presenter ?? "", filmIt: scene?.filmIt ?? "" };
  });
}

/** The reference's own angle for a line, when both show the same kind of thing: someone on camera, or a place alone. */
export function angleFor(piece: Piece | undefined, showsPerson: boolean): string {
  return piece && (piece.presenter !== "") === showsPerson ? (piece.filmIt ?? "").trim().slice(0, MAX_WAY_CHARS) : "";
}

const NOBODY = /^(?:none|nobody|no[ -]?one|no person|n\/a)\b/iu;

/** What the person on camera does in a scene, or nothing when the scene shows nobody. */
export function onCamera(presenter: string): string {
  const does = presenter.trim();
  return NOBODY.test(does) ? "" : does;
}

/**
 * The same pictures, put where the reference would have them: the person where
 * it shows someone on camera, the places everywhere else. A reference that
 * opens on a room opens this video on a room. Every picture keeps its place in
 * the video, and the places keep their own order.
 */
export function orderedLike<T extends { readonly mediaId: string; readonly seconds: number }>(slots: readonly T[], copied: Copied, person: string): T[] {
  if (copied.scenes.length === 0) return [...slots];
  const seen = piecesOf(copied, slots.map((slot) => slot.seconds)).map((piece) => piece.presenter !== "");
  const at = [...slots.keys()];
  const best = [...at.filter((index) => seen[index]), ...at.filter((index) => !seen[index]).reverse()];
  const people = slots.filter((slot) => slot.mediaId === person);
  const places = slots.filter((slot) => slot.mediaId !== person);
  const takes = new Set(best.slice(0, people.length));
  return slots.map((slot, index) => {
    const next = takes.has(index) ? people.shift() : places.shift();
    return { ...slot, mediaId: next?.mediaId ?? slot.mediaId };
  });
}

/**
 * The places alone, with the person filmed inside each one where the reference
 * shows someone on camera. Null when it never does: there is nobody to put in.
 */
export function inRooms<T extends { readonly seconds: number }>(rooms: readonly T[], copied: Copied): (T & { readonly inRoom?: boolean })[] | null {
  const pieces = piecesOf(copied, rooms.map((room) => room.seconds));
  if (pieces.every((piece) => piece.presenter === "")) return null;
  return rooms.map((room, index) => (pieces[index]?.presenter ? { ...room, inRoom: true } : room));
}

/** What the script writer is told about one line: its picture, then how the reference films that moment. */
export function filmedLike(name: string, piece: Piece | undefined, talking: boolean): string {
  const moves = piece?.moves ? `${talking ? "The camera moves like this" : "The reference moves like this, so go the same way but small and slow, from where this photo was taken"}: ${piece.moves}.` : "";
  const acts = talking && piece?.presenter ? `The person moves like this: ${piece.presenter}.` : "";
  return [name, moves, acts].filter(Boolean).join(". ").replaceAll("..", ".");
}

const SELFIE = /\bselfie\b|arm['’]?s[ -]length|\b(?:holds?|holding) (?:the|a|their|her|his|own) (?:own )?(?:phone|camera|smartphone)\b/iu;

/** Who films a reference. Videos watched before this was asked are read from how their camera was described. */
export function filmedLikeOf(watched: { readonly filmedBy: "self" | "other" | ""; readonly cameraStyle: string; readonly scenes: readonly { readonly shot: string; readonly camera: string; readonly presenter: string }[] }): "self" | "reference" | undefined {
  const seen = watched.scenes.filter((scene) => onCamera(scene.presenter) !== "");
  if (watched.filmedBy !== "") return watched.filmedBy === "self" ? "self" : "reference";
  if (seen.length === 0) return undefined;
  return SELFIE.test([watched.cameraStyle, ...seen.flatMap((scene) => [scene.shot, scene.camera, scene.presenter])].join(". ")) ? "self" : "reference";
}

/** How a watched video feels, for whoever directs the new one. */
export function vibeOf(watched: { readonly mood: string; readonly pacing: string; readonly cameraStyle: string; readonly presenterStyle: string }): string {
  const said = [
    ["Mood", watched.mood],
    ["Pace", watched.pacing],
    ["Camera", watched.cameraStyle],
    ["The person", watched.presenterStyle],
  ].flatMap(([name, value]) => (value?.trim() ? [`${name}: ${value.trim()}`] : []));
  return said.length > 0 ? `Vibe to match, from the reference video. ${said.join(". ")}.`.replaceAll("..", ".").slice(0, 900) : "";
}

/** The most of a reference's own words the script writer is given to hear how they talk. */
const MAX_HEARD = 1200;

/** The words heard in a reference, whole lines only, up to what fits. */
function heardIn(scenes: readonly { readonly says: string }[]): string {
  const lines: string[] = [];
  let used = 0;
  for (const line of scenes.map((scene) => scene.says.trim()).filter(Boolean)) {
    used += line.length + 3;
    if (used > MAX_HEARD) break;
    lines.push(`"${line}"`);
  }
  return lines.join(" ");
}

/** How a reference is built and how the person in it talks, for the script to follow. Its facts and who is in it stay out. */
export function shapeOf(watched: { readonly hook: string; readonly style: string; readonly pacing: string; readonly presenterStyle: string; readonly scenes: readonly { readonly visual: string; readonly says: string }[] }): string {
  const scenes = watched.scenes.map((scene, index) => `${index + 1}. ${scene.visual.trim()}`).join(" ");
  const heard = heardIn(watched.scenes);
  return [
    "Follow the order, pace and style of a reference video. Never use its people, places, names, prices or facts, and never copy its sentences.",
    watched.hook.trim() !== "" ? `How it opens: ${watched.hook.trim()}` : "",
    watched.style.trim() !== "" ? `Style: ${watched.style.trim()}` : "",
    watched.pacing.trim() !== "" ? `Pace: ${watched.pacing.trim()}` : "",
    heard !== "" && watched.presenterStyle.trim() !== "" ? `How the person talks: ${watched.presenterStyle.trim()}` : "",
    heard !== "" ? `What is heard in it, only to learn how they talk (how they open, name each room, link one line to the next and sign off). Write new words that sound like the same kind of person: ${heard}` : "",
    scenes !== "" ? `Scenes: ${scenes}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
