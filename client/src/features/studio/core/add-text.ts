import { projectDuration } from "./find.ts";
import { addItem } from "./ops.ts";
import { type Item, type Project, type Result, type Track } from "./types.ts";

export const START_TEXT = "Your text";

const free = (track: Track, start: number, end: number): boolean => track.items.every((item) => item.start + item.duration <= start + 1e-9 || item.start >= end - 1e-9);

/** Where new text starts: at the playhead, or a little before the end when the playhead is past the last clip, where nothing is seen. */
export function textStart(project: Project, playhead: number, seconds: number): number {
  const end = projectDuration(project);
  return end > 0 && playhead >= end - 0.5 ? Math.max(0, end - seconds) : playhead;
}

/** Heights to try for new text, the first free one wins. */
const PLACES = [0.3, 0.42, 0.54, 0.66, 0.78, 0.9, 0.18, 0.08];
/** Half the height of a line of new text, with a little air. */
const HALF = 0.04;
/** About how wide a letter is, and how tall a line is, for a letter size of 1. */
const LETTER = 0.55;
const LINE = 1.25;

type Words = Extract<Item, { kind: "text" | "caption" }>;

/** The part of the height some words take up, near enough to keep others off them. */
function band({ text, style }: Words, project: Project): { readonly from: number; readonly to: number } {
  const lines = Math.max(1, Math.ceil((text.length * style.size * LETTER) / (project.width * 0.9)));
  const height = Math.min(1, (lines * style.size * LINE) / project.height);
  const middle = Math.min(1 - height / 2, Math.max(height / 2, style.y));
  return { from: middle - height / 2, to: middle + height / 2 };
}

/** A height with no words near it at that moment. When every one is taken, the one furthest from the rest. */
function freeHeight(project: Project, start: number, end: number): number {
  const taken = project.tracks
    .flatMap((track) => track.items)
    .flatMap((item) => ((item.kind === "text" || item.kind === "caption") && item.start < end && item.start + item.duration > start ? [band(item, project)] : []));
  const gap = (y: number): number => Math.min(1, ...taken.map(({ from, to }) => Math.max(from - y, y - to) - HALF));
  const between = Array.from({ length: 45 }, (_, i) => 0.06 + i * 0.02);
  return PLACES.find((y) => gap(y) >= 0) ?? between.reduce((best, y) => (gap(y) > gap(best) + 1e-9 ? y : best), PLACES[0]!);
}

/** Puts new text on the video. Where there is text at that moment already, it goes on a line of its own and at a free height, so it is never refused. */
export function addText(project: Project, id: string, start: number, seconds: number, newTrackId: string): Result<Project> {
  const tracks = project.tracks.filter((track) => track.kind === "text");
  const open = tracks.find((track) => free(track, start, start + seconds));
  const item: Item = { kind: "text", id, start, duration: seconds, text: START_TEXT, style: { preset: "classic", color: "#ffffff", size: 72, y: freeHeight(project, start, start + seconds) } };
  if (open) return addItem(project, open.id, item);
  return addItem({ ...project, tracks: [...project.tracks, { id: newTrackId, kind: "text", items: [] }] }, newTrackId, item);
}
