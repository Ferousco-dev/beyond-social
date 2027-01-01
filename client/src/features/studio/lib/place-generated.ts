import { endOf } from "../core/find.ts";
import { addAsset, addItem, deleteItem } from "../core/ops.ts";
import { trimClip } from "../core/scenes.ts";
import { useStudio } from "../store/editor-store";
import { makeId } from "./format";
import { mediaRef } from "./media-ref";

export interface Placed {
  /** Set when the clip could not be added. */
  readonly error: string | null;
  /** Where the clip starts on the timeline, when it was placed. */
  readonly start?: number;
}

/**
 * Adds a finished, already adopted video after the last clip on the video
 * track and selects it. A clip that plays under a voiceover is placed muted,
 * so its own sound never talks over the voice.
 */
export function placeGeneratedVideo(mediaId: string, seconds: number, name: string, volume = 1, speech?: boolean, replaces?: string): Placed {
  const store = useStudio.getState();
  const src = mediaRef(mediaId);
  const clipId = makeId();
  const track = store.history.present.tracks.find((t) => t.kind === "video");
  const existing = track?.items.find((item) => item.kind === "video" && item.src === src);
  if (existing?.kind === "video") {
    store.select(existing.id);
    return { error: null, start: existing.start };
  }
  const old = replaces === undefined ? undefined : track?.items.find((item) => item.kind === "video" && item.id === replaces);
  const start = old ? old.start : (track?.items.reduce((latest, i) => Math.max(latest, endOf(i)), 0) ?? 0);
  const length = old ? Math.min(seconds, old.duration) : seconds;
  const error = store.edit((p) => {
    const withAsset = addAsset(p, { src, name, kind: "video", duration: seconds, ai: true, ...(speech === undefined ? {} : { speech }) });
    if (!withAsset.ok) return withAsset;
    const fitted = old && length < old.duration ? trimClip(withAsset.value, old.id, "end", old.start + length) : withAsset;
    if (!fitted.ok) return fitted;
    const cleared = old ? deleteItem(fitted.value, old.id) : withAsset;
    return cleared.ok
      ? addItem(cleared.value, track?.id ?? "video", { kind: "video", id: clipId, start, duration: length, src, trimIn: 0, sourceDuration: seconds, volume })
      : cleared;
  });
  if (error) return { error };
  store.select(clipId);
  return { error: null, start };
}
