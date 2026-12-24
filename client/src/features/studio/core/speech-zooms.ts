import { bubbleOf } from "./bubble.ts";
import { endOf, fail, ok, replaceTrack } from "./find.ts";
import { type Item, type Keyframe, type Project, type Result } from "./types.ts";

/** How far the picture comes in while a phrase is said. More than this crops a head filmed from the waist up. */
export const ZOOM = 1.15;
/** How long the picture takes to come in, and to go back out. */
export const ZOOM_RAMP = 0.2;
/** A phrase shorter than this is over before a zoom can be seen. */
const SHORTEST_PHRASE = 0.8;
/** A clip holds 30 keyframes and a zoom is four of them. */
const KEYFRAMES_PER_CLIP = 30;
/** A zoomed frame slides down by this share of its spare height, so the face stays in the picture. */
const FACE_SHARE = 0.6;
const ZOOMED_Y = 0.5 + ((ZOOM - 1) / 2) * FACE_SHARE;

type VideoItem = Extract<Item, { kind: "video" }>;
interface Phrase {
  readonly start: number;
  readonly end: number;
}

const round = (seconds: number): number => Math.round(seconds * 1000) / 1000;

/** A keyframe with its place and size taken off, or nothing when that was all it held. */
function unmoved(k: Keyframe): Keyframe[] {
  return k.opacity === undefined ? [] : [{ t: k.t, opacity: k.opacity }];
}

/** The clips that fill the frame: the ones a zoom is seen on. A person in a bubble is left alone. */
function fullFrame(project: Project): Set<string> {
  return new Set(project.tracks.flatMap((track) => track.items.filter((item) => item.kind === "video" && !bubbleOf(track, item)).map((item) => item.id)));
}

/** The stretches where words are said, in order, as the captions heard them. */
function phrases(project: Project): Phrase[] {
  return project.tracks
    .flatMap((track) => track.items)
    .filter((item) => item.kind === "caption")
    .map((item) => ({ start: item.start, end: endOf(item) }))
    .sort((a, b) => a.start - b.start);
}

function zoomFor(clip: VideoItem, phrase: Phrase): Keyframe[] {
  const from = round(Math.max(0, phrase.start - clip.start));
  const to = round(Math.min(clip.duration, phrase.end - clip.start));
  if (to - from < SHORTEST_PHRASE) return [];
  return [
    { t: from, scale: 1, y: 0.5 },
    { t: round(from + ZOOM_RAMP), scale: ZOOM, y: ZOOMED_Y },
    { t: round(to - ZOOM_RAMP), scale: ZOOM, y: ZOOMED_Y },
    { t: to, scale: 1, y: 0.5 },
  ];
}

/** A clip holding these keyframes, or none at all: a clip saved with an empty list would differ from one never animated. */
function withKeyframes(clip: VideoItem, keyframes: Keyframe[]): VideoItem {
  const { keyframes: _dropped, ...rest } = clip;
  return keyframes.length > 0 ? { ...rest, keyframes } : rest;
}

const isZoomedIn = (clip: Item): boolean => "keyframes" in clip && (clip.keyframes ?? []).some((k) => (k.scale ?? 1) > 1);

/** Whether any clip that fills the frame comes in closer at some moment. */
export function hasZooms(project: Project): boolean {
  const full = fullFrame(project);
  return project.tracks.some((track) => track.items.some((item) => full.has(item.id) && isZoomedIn(item)));
}

function onFullFrame(project: Project, change: (clip: VideoItem) => VideoItem): Project {
  const full = fullFrame(project);
  return project.tracks.reduce((next, track) => {
    if (!track.items.some((item) => full.has(item.id))) return next;
    return replaceTrack(next, { ...track, items: track.items.map((item) => (item.kind === "video" && full.has(item.id) ? change(item) : item)) });
  }, project);
}

/** Puts every clip that fills the frame back at its full size. Fades set by hand are kept. */
export function removeZooms(project: Project): Result<Project> {
  return ok(
    onFullFrame(project, (clip) => {
      const kept = (clip.keyframes ?? []).flatMap(unmoved);
      return withKeyframes(clip, kept);
    }),
  );
}

/**
 * Brings the picture in closer while every other phrase is said, starting with
 * the first, and back out for the phrase between. It follows the captions, so
 * a zoom starts on a word and never in the middle of one.
 */
export function zoomOnSpeech(project: Project): Result<Project> {
  const said = phrases(project);
  if (said.length === 0) return fail("Generate captions first. The zooms follow the words.");
  const emphasised = said.filter((_, index) => index % 2 === 0);
  let placed = 0;
  const next = onFullFrame(project, (clip) => {
    const kept = (clip.keyframes ?? []).flatMap(unmoved);
    const room = Math.floor((KEYFRAMES_PER_CLIP - kept.length) / 4);
    const zooms = emphasised
      .filter((phrase) => phrase.start >= clip.start - 1e-9 && phrase.start < endOf(clip))
      .map((phrase) => zoomFor(clip, phrase))
      .filter((zoom) => zoom.length > 0)
      .slice(0, room);
    placed += zooms.length;
    const keyframes = [...kept, ...zooms.flat()].sort((a, b) => a.t - b.t);
    return withKeyframes(clip, keyframes);
  });
  if (placed === 0) return fail("No phrase is long enough to zoom on.");
  return ok(next);
}
