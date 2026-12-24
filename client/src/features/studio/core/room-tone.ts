import { projectDuration } from "./find.ts";
import { type Project } from "./types.ts";
import { speechSpans } from "./voices.ts";

/** How loud the room is: just enough that a voice is never heard over dead silence. */
export const ROOM_LEVEL = 0.006;
/** The room is made once at this length and played round and round. */
export const ROOM_SECONDS = 6;
/** How long the room takes to come in at the start of the video and go out at its end. */
export const ROOM_FADE = 0.3;

const JOIN_SECONDS = 0.25;

/** A small, repeatable pseudo-random source, so the room is the same every time it is made. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/**
 * The quiet air of an ordinary room, made here so nothing is downloaded or
 * licensed: soft hiss with most of its weight low down, as a phone hears a
 * room with nobody talking. Its end is blended into its start, so it plays
 * round and round without a click.
 */
export function roomTone(rate: number): Float32Array {
  const length = Math.round(ROOM_SECONDS * rate);
  const join = Math.round(JOIN_SECONDS * rate);
  const random = seeded(23);
  const low = Math.exp((-2 * Math.PI * 500) / rate);
  const air = Math.exp((-2 * Math.PI * 3500) / rate);
  const raw = new Float32Array(length + join);
  let body = 0;
  let hiss = 0;
  for (let index = 0; index < raw.length; index += 1) {
    const white = random() * 2 - 1;
    body = low * body + (1 - low) * white;
    hiss = air * hiss + (1 - air) * white;
    raw[index] = body + hiss * 0.15;
  }
  const tone = raw.slice(0, length);
  for (let index = 0; index < join; index += 1) {
    const turn = (index / join) * (Math.PI / 2);
    tone[index] = raw[index]! * Math.sin(turn) + raw[length + index]! * Math.cos(turn);
  }
  let energy = 0;
  for (const sample of tone) energy += sample * sample;
  const scale = ROOM_LEVEL / Math.sqrt(energy / length);
  for (let index = 0; index < length; index += 1) tone[index] = tone[index]! * scale;
  return tone;
}

/** A video with a voice in it gets a room under it. One with no voice is left as it was made. */
export function hasRoom(project: Project): boolean {
  return speechSpans(project).length > 0;
}

/**
 * How much of the room is heard at a moment: all of it from start to end of a
 * video with a voice, fading at both ends. It runs under the whole video and
 * not only under the words, because a room that comes and goes is noticed.
 */
export function roomLevel(project: Project, time: number): number {
  if (!hasRoom(project)) return 0;
  const end = projectDuration(project);
  const fade = Math.min(ROOM_FADE, end / 2);
  if (fade <= 0) return 0;
  return Math.max(0, Math.min(1, time / fade, (end - time) / fade));
}

/** The room's level as a line through these points, for an export to follow. */
export function roomLine(project: Project, from: number, to: number): readonly { readonly at: number; readonly level: number }[] {
  const end = projectDuration(project);
  const fade = Math.min(ROOM_FADE, end / 2);
  const corners = [fade, end - fade].filter((at) => at > from && at < to);
  return [from, ...corners, to].map((at) => ({ at, level: roomLevel(project, at) }));
}
