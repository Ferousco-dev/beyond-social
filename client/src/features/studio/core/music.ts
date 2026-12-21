import { MUSIC_TRACK_ID, ok, projectDuration } from "./find.ts";
import { type Project, type Result } from "./types.ts";

export { MUSIC_TRACK_ID };
/** Quiet enough to sit under speech. */
export const DEFAULT_MUSIC_VOLUME = 0.25;

export interface Music {
  readonly src: string;
  /** The length of one play of the track, in seconds. */
  readonly seconds: number;
  readonly volume: number;
}

/** How long the video runs, not counting the music already under it. */
export const contentLength = projectDuration;

/** The music under the video now, if any. */
export function currentMusic(project: Project): Music | null {
  const first = project.tracks.find((track) => track.id === MUSIC_TRACK_ID)?.items[0];
  return first?.kind === "audio" ? { src: first.src, seconds: first.sourceDuration, volume: first.volume } : null;
}

/**
 * Puts the whole song under the video from the start, so it can be moved and
 * trimmed on the timeline. Whatever runs past the last clip is not heard.
 * Passing null takes the music out.
 */
export function setBackgroundMusic(project: Project, music: Music | null, newId: () => string): Result<Project> {
  const others = project.tracks.filter((track) => track.id !== MUSIC_TRACK_ID);
  if (!music || contentLength(project) <= 0 || music.seconds <= 0) return ok({ ...project, tracks: others });
  const kept = project.tracks.find((track) => track.id === MUSIC_TRACK_ID)?.items[0];
  const id = kept?.kind === "audio" && kept.src === music.src ? kept.id : newId();
  const song = { kind: "audio" as const, id, start: 0, duration: music.seconds, src: music.src, trimIn: 0, sourceDuration: music.seconds, volume: music.volume };
  return ok({ ...project, tracks: [...others, { id: MUSIC_TRACK_ID, kind: "audio", items: [song] }] });
}
