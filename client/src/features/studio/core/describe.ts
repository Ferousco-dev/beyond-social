import { endOf, projectDuration } from "./find.ts";
import { gapsIn, scenesOf } from "./scenes.ts";
import { partBehind } from "./scene-person.ts";
import { type Project } from "./types.ts";

/** What a clip made by AI shows and says, so the assistant knows without watching it. */
function made(project: Project, itemId: string): { shows?: string; says?: string } {
  const part = partBehind(project, itemId);
  return part ? { shows: part.prompt.slice(0, 160), ...(part.says ? { says: part.says.slice(0, 300) } : {}) } : {};
}

/**
 * A compact description of the project for the assistant: what is on the
 * timeline, with the ids it needs to refer to things. Long text is shortened
 * so the description stays small however big the project is.
 */
export function describeProject(
  project: Project,
  playhead: number,
  notes: Readonly<Record<string, string>> = {},
  selection: { readonly start: number; readonly end: number } | null = null,
  picked: string | null = null,
): string {
  const round = (n: number): number => Math.round(n * 100) / 100;
  const places = new Map(scenesOf(project).map((scene, index) => [scene.id, index + 1]));
  const gaps = gapsIn(project).map((gap) => ({ start: round(gap.from), end: round(gap.to) }));
  const items = project.tracks.flatMap((track) =>
    track.items.map((item) => ({
      id: item.id,
      kind: item.kind,
      track: track.id,
      ...(places.has(item.id) ? { scene: places.get(item.id) } : {}),
      ...(item.id === picked ? { selected: true } : {}),
      start: round(item.start),
      end: round(endOf(item)),
      ...(item.kind === "caption" || item.kind === "text" ? { text: item.text.slice(0, 80) } : {}),
      ...((item.kind === "video" || item.kind === "audio") && project.assets?.find((a) => a.src === item.src)?.name ? { name: project.assets.find((a) => a.src === item.src)?.name } : {}),
      ...made(project, item.id),
      ...(notes[item.id] ? { notes: notes[item.id] } : {}),
      ...(item.kind === "video" || item.kind === "audio" ? { volume: item.volume, sourceSeconds: round(item.sourceDuration), trimIn: round(item.trimIn) } : {}),
    })),
  );
  return JSON.stringify({
    playhead: round(playhead),
    duration: round(projectDuration(project)),
    ...(selection ? { selection: { start: round(selection.start), end: round(selection.end) } } : {}),
    ...(gaps.length > 0 ? { blackGaps: gaps } : {}),
    items: items.slice(0, 120),
  });
}
