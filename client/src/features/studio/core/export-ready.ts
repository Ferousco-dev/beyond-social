import { projectDuration } from "./find.ts";
import { type Project } from "./types.ts";

/**
 * Why this video cannot be exported yet, or null when it can. A long video
 * whose parts are still being made would export with gaps or a short ending.
 */
export function exportBlocker(project: Project): string | null {
  if (projectDuration(project) <= 0) return "Add something to the timeline before exporting.";
  const generation = project.generation;
  const waiting = generation?.parts?.some((part) => part.state === "pending" || part.state === "running") ?? false;
  if (generation?.state === "running" && waiting) {
    return "Some parts are still being made. Export once they are all on the timeline.";
  }
  return null;
}
