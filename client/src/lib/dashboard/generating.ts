import { z } from "zod";

/** One long video in the person's work list, as the server reports it. */
export const generatingSchema = z.object({
  project_id: z.string().uuid(),
  state: z.enum(["running", "paused", "completed", "failed"]),
  progress: z.number().int().min(0).max(100),
});
export type Generating = z.infer<typeof generatingSchema>;

/** What a project row shows: still being made, with how far along, or finished. */
export type RowStatus = { readonly kind: "generating"; readonly progress: number } | { readonly kind: "done" };

/** The status of each project, by id. The newest video of a project wins; a failed one shows nothing. */
export function rowStatuses(videos: readonly Generating[]): Map<string, RowStatus> {
  const rows = new Map<string, RowStatus>();
  for (const video of videos) {
    if (rows.has(video.project_id)) continue;
    if (video.state === "running" || video.state === "paused") rows.set(video.project_id, { kind: "generating", progress: video.progress });
    else if (video.state === "completed") rows.set(video.project_id, { kind: "done" });
  }
  return rows;
}

/** The projects that were being made at the last look and are finished now: these get the chime. */
export function justFinished(before: ReadonlyMap<string, RowStatus>, after: ReadonlyMap<string, RowStatus>): string[] {
  return [...after].filter(([id, status]) => status.kind === "done" && before.get(id)?.kind === "generating").map(([id]) => id);
}

/** Look often while something is being made, rarely otherwise, so a video started elsewhere still shows up. */
export function lookEvery(rows: ReadonlyMap<string, RowStatus>): number {
  return [...rows.values()].some((status) => status.kind === "generating") ? 5_000 : 60_000;
}
