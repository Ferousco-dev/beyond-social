/** The longest and shortest music kie.ai can make, in seconds. */
export const MIN_MUSIC_SECONDS = 10;
export const MAX_MUSIC_SECONDS = 360;
/** Music made before any clip is on the timeline. */
export const DEFAULT_MUSIC_SECONDS = 30;
export const MAX_MUSIC_WORDS = 400;

/** Music as long as the video, within what kie.ai can make. */
export function musicSeconds(videoSeconds: number): number {
  if (!Number.isFinite(videoSeconds) || videoSeconds <= 0) return DEFAULT_MUSIC_SECONDS;
  return Math.min(MAX_MUSIC_SECONDS, Math.max(MIN_MUSIC_SECONDS, Math.ceil(videoSeconds)));
}

/** The person's description as kie.ai is sent it: one line, within the limit. Empty means nothing to make. */
export function musicStyle(words: string): string {
  return words.replace(/\s+/g, " ").trim().slice(0, MAX_MUSIC_WORDS);
}

/** The name a made track is saved under in "Your music". */
export function musicLabel(words: string, track: number): string {
  const suffix = ` ${track + 1}`;
  const name = musicStyle(words).slice(0, 60 - "AI music: ".length - suffix.length).trimEnd() || "Music";
  return `AI music: ${name}${suffix}`;
}
