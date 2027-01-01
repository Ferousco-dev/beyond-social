import { type Bubble } from "./bubble.ts";
import { endOf, ok } from "./find.ts";
import { addAsset, addItem, replaceCaptions } from "./ops.ts";
import { spread, voiceOf } from "./scenes.ts";
import { scriptCaptions } from "./script-captions.ts";
import { type Item, type Project, type Result } from "./types.ts";

/** One file of a long video and where it belongs on the timeline. */
export interface PartPlacement {
  readonly src: string;
  readonly name: string;
  readonly kind: "video" | "audio";
  readonly start: number;
  readonly duration: number;
  readonly volume: number;
  /** Someone talks in this file. */
  readonly speech?: boolean;
  /** The whole source length, when the file runs longer than its slot. */
  readonly sourceSeconds?: number;
  /** Where in the source this slot starts, when one file fills several slots. */
  readonly trimIn?: number;
  /** Set for a clip that plays over the video in a bubble, on the overlay track. */
  readonly track?: "overlay";
  readonly bubble?: Bubble;
}

/**
 * Puts a long video's files where they belong, in one edit: each is lifted
 * off its track and set back at its slot, so parts can arrive in any order
 * and move up when an earlier part turns out shorter without ever being
 * refused for overlapping each other on the way. A file already on the
 * timeline keeps everything else the person changed about it.
 */
export function arrangeParts(project: Project, placements: readonly PartPlacement[], newId: () => string): Result<Project> {
  const sources = new Set(placements.map((placement) => placement.src));
  const lifted = new Map<string, { trackId: string; item: Item }[]>();
  let next: Project = {
    ...project,
    tracks: project.tracks.map((track) => ({
      ...track,
      items: track.items.filter((item) => {
        if (!("src" in item) || !sources.has(item.src)) return true;
        lifted.set(item.src, [...(lifted.get(item.src) ?? []), { trackId: track.id, item }]);
        return false;
      }),
    })),
  };
  for (const pieces of lifted.values()) pieces.sort((a, b) => a.item.start - b.item.start);
  for (const placement of placements) {
    const previous = lifted.get(placement.src)?.shift();
    const trackId = previous?.trackId ?? next.tracks.find((track) => track.kind === (placement.track ?? placement.kind))?.id ?? placement.track ?? placement.kind;
    const withAsset = addAsset(next, { src: placement.src, name: placement.name, kind: placement.kind, duration: Math.max(placement.duration, placement.sourceSeconds ?? 0), ...(placement.speech ? { speech: true } : {}) });
    if (!withAsset.ok) return withAsset;
    const item: Item = previous
      ? { ...previous.item, start: placement.start }
      : { kind: placement.kind, id: newId(), start: placement.start, duration: placement.duration, src: placement.src, trimIn: placement.trimIn ?? 0, sourceDuration: Math.max(placement.duration + (placement.trimIn ?? 0), placement.sourceSeconds ?? 0), volume: placement.volume, ...(placement.kind === "video" && placement.bubble ? { bubble: placement.bubble } : {}) };
    const placed = addItem(withAsset.value, trackId, item);
    if (!placed.ok) return placed;
    next = placed.value;
  }
  return ok(captionsAlong(project, next));
}

/** Captions go wherever the clip they write down was put, so a part set back in its slot keeps its own words. */
function captionsAlong(before: Project, after: Project): Project {
  const starts = new Map(after.tracks.flatMap((track) => track.items.map((item) => [item.id, item.start] as const)));
  const scenes = before.tracks.find((track) => track.kind === "video")?.items ?? [];
  const moved = (caption: Item): number => {
    const clip = voiceOf(before, caption) ?? scenes.find((scene) => caption.start >= scene.start && caption.start < endOf(scene));
    return clip ? (starts.get(clip.id) ?? clip.start) - clip.start : 0;
  };
  return {
    ...after,
    tracks: after.tracks.map((track) => {
      if (!track.items.some((item) => item.kind === "caption" && moved(item) !== 0)) return track;
      return { ...track, items: spread(track.items.map((item) => (item.kind === "caption" ? { ...item, start: Math.max(0, item.start + moved(item)) } : item))) };
    }),
  };
}

/** A clip whose words are known from the script: what is said in it and where it sits. */
export interface SpokenClip {
  readonly src: string;
  readonly says: string;
  readonly start: number;
  readonly duration: number;
}

/**
 * Captions for the spoken clips that have just landed, made from the script
 * so nothing is listened to or paid for. A clip that was already on the
 * timeline `before` is left alone, so captions the person edited or removed
 * are never written again.
 */
export function captionArrivals(before: Project, after: Project, clips: readonly SpokenClip[], newId: () => string): Result<Project> {
  const known = new Set(before.tracks.flatMap((track) => track.items.flatMap((item) => ("src" in item ? [item.src] : []))));
  const style = after.tracks.flatMap((track) => track.items).find((item) => item.kind === "caption");
  let next = after;
  for (const clip of clips) {
    if (known.has(clip.src) || clip.says.trim() === "") continue;
    const captions = scriptCaptions(clip.says, clip, newId, style?.kind === "caption" ? style.style : undefined);
    const placed = replaceCaptions(next, clip.start, clip.start + clip.duration, captions);
    if (!placed.ok) return placed;
    next = placed.value;
  }
  return ok(next);
}
