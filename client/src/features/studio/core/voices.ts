import { endOf, speedOf } from "./find.ts";
import { MUSIC_TRACK_ID } from "./music.ts";
import { type Item, type Project } from "./types.ts";

/** What a sound on the timeline is, so each kind can look different. */
export type AudioRole = "music" | "voice" | "sound";

type Media = Extract<Item, { kind: "video" | "audio" }>;

/** Whether someone talks in this clip or sound, as far as the project knows. */
export function speaks(project: Project, item: Item): boolean {
  return "src" in item && (project.assets ?? []).some((asset) => asset.src === item.src && asset.speech === true);
}

/** Music on the music track, a voice when someone talks in it, otherwise a sound. */
export function audioRole(project: Project, trackId: string, item: Item): AudioRole {
  if (trackId === MUSIC_TRACK_ID) return "music";
  return speaks(project, item) ? "voice" : "sound";
}

/** How loud music plays while someone talks, and how long it takes to dip and come back. */
export const DUCK_LEVEL = 0.3;
export const DUCK_FADE = 0.3;

export interface Span {
  readonly start: number;
  readonly end: number;
}

const spansCache = new WeakMap<Project, readonly Span[]>();

/**
 * When someone is heard, in timeline seconds: every clip or sound that talks
 * and is not muted. Spans closer than two fades are joined, so music does not
 * bob up between sentences.
 */
export function speechSpans(project: Project): readonly Span[] {
  const cached = spansCache.get(project);
  if (cached) return cached;
  const raw = project.tracks
    .filter((track) => track.id !== MUSIC_TRACK_ID)
    .flatMap((track) => track.items)
    .filter((item): item is Media => (item.kind === "video" || item.kind === "audio") && item.volume > 0 && speaks(project, item))
    .map((item) => ({ start: item.start, end: endOf(item) }))
    .sort((a, b) => a.start - b.start);
  const joined: Span[] = [];
  for (const span of raw) {
    const last = joined[joined.length - 1];
    if (last && span.start - last.end < 2 * DUCK_FADE) joined[joined.length - 1] = { start: last.start, end: Math.max(last.end, span.end) };
    else joined.push(span);
  }
  spansCache.set(project, joined);
  return joined;
}

/** How loud music is at a moment: full, dipped under speech, or fading between the two. */
export function musicLevel(spans: readonly Span[], time: number): number {
  let level = 1;
  for (const { start, end } of spans) {
    if (time >= start && time <= end) return DUCK_LEVEL;
    const before = start - time;
    const after = time - end;
    const near = before > 0 && before < DUCK_FADE ? before : after > 0 && after < DUCK_FADE ? after : null;
    if (near !== null) level = Math.min(level, DUCK_LEVEL + (1 - DUCK_LEVEL) * (near / DUCK_FADE));
  }
  return level;
}

/**
 * The music's loudness as a line through these points, from `from` to `to`,
 * for an export to follow. Between two points the level changes evenly, which
 * is exactly how musicLevel moves.
 */
export function levelPoints(spans: readonly Span[], from: number, to: number): readonly { readonly at: number; readonly level: number }[] {
  const corners = spans.flatMap(({ start, end }) => [start - DUCK_FADE, start, end, end + DUCK_FADE]).filter((at) => at > from && at < to);
  return [from, ...corners, to].map((at) => ({ at, level: musicLevel(spans, at) }));
}

/**
 * Marks what the captions heard talking. A word heard while a sound file plays
 * marks that file (an uploaded recording becomes a voice); only where no sound
 * file plays does it mark the video clip, so a voice laid over pictures does
 * not mark the pictures as talking.
 */
export function markSpeakers(project: Project, words: readonly Span[]): Project {
  const voices = project.tracks.flatMap((track) => (track.id === MUSIC_TRACK_ID ? [] : track.items)).filter((item) => item.kind === "audio" && item.volume > 0);
  const heard = new Set<string>();
  for (const word of words) {
    const at = (word.start + word.end) / 2;
    const playing = voices.filter((voice) => at >= voice.start && at < endOf(voice));
    for (const voice of playing) if ("src" in voice) heard.add(voice.src);
    const covered = playing.length > 0;
    for (const item of project.tracks.flatMap((track) => track.items)) {
      if (item.kind !== "video" || item.volume === 0 || at < item.start || at >= endOf(item)) continue;
      if (!covered) heard.add(item.src);
    }
  }
  if (heard.size === 0) return project;
  return { ...project, assets: (project.assets ?? []).map((asset) => (heard.has(asset.src) && asset.speech !== true ? { ...asset, speech: true } : asset)) };
}

const musicCache = new WeakMap<Project, ReadonlySet<string>>();

/** The ids of the music pieces, the only sounds that dip under speech. */
export function musicIds(project: Project): ReadonlySet<string> {
  const cached = musicCache.get(project);
  if (cached) return cached;
  const ids = new Set(project.tracks.find((track) => track.id === MUSIC_TRACK_ID)?.items.map((item) => item.id) ?? []);
  musicCache.set(project, ids);
  return ids;
}

/** How long a sound takes to come in and go out at its edges, so a join never clicks or jumps. */
export const EDGE_FADE = 0.03;

const fadeOf = (item: Media): number => Math.min(EDGE_FADE, item.duration / 2);

/** Whether `next` carries straight on from `item` in the same file, as the two halves of a split clip do. */
function carriesOn(item: Media, next: Media): boolean {
  return (
    item.src === next.src &&
    speedOf(item) === speedOf(next) &&
    Math.abs(endOf(item) - next.start) < 1e-3 &&
    Math.abs(item.trimIn + item.duration * speedOf(item) - next.trimIn) < 1e-2
  );
}

interface Edges {
  readonly fadesIn: boolean;
  readonly fadesOut: boolean;
}

const edgesCache = new WeakMap<Project, ReadonlyMap<string, Edges>>();

/** Which ends of each sound fade. A split clip plays through its split without a dip. */
function edgesOf(project: Project): ReadonlyMap<string, Edges> {
  const cached = edgesCache.get(project);
  if (cached) return cached;
  const edges = new Map<string, Edges>();
  for (const track of project.tracks) {
    const media = track.items.filter((item): item is Media => item.kind === "video" || item.kind === "audio");
    media.forEach((item, index) => {
      const before = media[index - 1];
      const after = media[index + 1];
      edges.set(item.id, { fadesIn: !(before && carriesOn(before, item)), fadesOut: !(after && carriesOn(item, after)) });
    });
  }
  edgesCache.set(project, edges);
  return edges;
}

/** How far a sound has come in or gone out at a moment: 0 at a faded edge, 1 once it is fully there. */
export function edgeLevel(project: Project, item: Media, time: number): number {
  const fade = fadeOf(item);
  if (fade <= 0) return 1;
  const edges = edgesOf(project).get(item.id) ?? { fadesIn: true, fadesOut: true };
  const coming = edges.fadesIn ? (time - item.start) / fade : 1;
  const going = edges.fadesOut ? (endOf(item) - time) / fade : 1;
  return Math.max(0, Math.min(1, coming, going));
}

/** How loud a clip or sound plays at a moment: its own volume, capped at full, faded at its edges, with music dipped under speech. */
export function playLevel(project: Project, item: Media, time: number): number {
  const own = Math.min(1, item.volume) * edgeLevel(project, item, time);
  return musicIds(project).has(item.id) ? own * musicLevel(speechSpans(project), time) : own;
}

/**
 * A sound's loudness as a line through these points, from `from` to `to`, for
 * an export to follow: every moment its level turns a corner, so the file
 * fades and dips exactly where the preview does.
 */
export function levelLine(project: Project, item: Media, from: number, to: number): readonly { readonly at: number; readonly level: number }[] {
  const fade = fadeOf(item);
  const dips = musicIds(project).has(item.id) ? speechSpans(project).flatMap(({ start, end }) => [start - DUCK_FADE, start, end, end + DUCK_FADE]) : [];
  const corners = [item.start + fade, endOf(item) - fade, ...dips].filter((at) => at > from && at < to).sort((a, b) => a - b);
  return [from, ...corners, to].map((at) => ({ at, level: playLevel(project, item, at) }));
}
