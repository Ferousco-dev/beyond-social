import { type History } from "./history.ts";
import { type Project } from "./types.ts";

/**
 * A file still uploading is shown from the device's own copy under a
 * stand-in reference, "media:pending-<id>". It is swapped for the real one
 * when the upload lands, and never saved while it is there.
 */
const PENDING = "pending-";

export const pendingId = (key: string): string => `${PENDING}${key}`;
export const isPendingId = (id: string): boolean => id.startsWith(PENDING);
const isPendingSrc = (src: string): boolean => src.startsWith(`media:${PENDING}`);

/** Whether any file in the project is still uploading, so it must not be saved or exported yet. */
export function hasPending(project: Project): boolean {
  if ((project.assets ?? []).some((asset) => isPendingSrc(asset.src))) return true;
  return project.tracks.some((track) => track.items.some((item) => "src" in item && isPendingSrc(item.src)));
}

/** The project with every use of one file pointed at another, or taken out when `to` is null. */
export function swapSrc(project: Project, from: string, to: string | null): Project {
  let changed = false;
  const assets = project.assets?.flatMap((asset) => {
    if (asset.src !== from) return [asset];
    changed = true;
    return to === null ? [] : [{ ...asset, src: to }];
  });
  const tracks = project.tracks.map((track) => {
    let touched = false;
    const items = track.items.flatMap((item) => {
      if (!("src" in item) || item.src !== from) return [item];
      touched = true;
      return to === null ? [] : [{ ...item, src: to }];
    });
    if (!touched) return track;
    changed = true;
    return { ...track, items };
  });
  if (!changed) return project;
  return { ...project, tracks, ...(assets ? { assets } : {}) };
}

/** Applies the swap to every step of undo and redo too, so undoing never brings back a stand-in. */
export function swapInHistory(history: History<Project>, from: string, to: string | null): History<Project> {
  return {
    past: history.past.map((project) => swapSrc(project, from, to)),
    present: swapSrc(history.present, from, to),
    future: history.future.map((project) => swapSrc(project, from, to)),
  };
}
