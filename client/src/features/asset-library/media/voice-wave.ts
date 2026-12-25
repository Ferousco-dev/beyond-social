export const WAVE_BARS = 48;

/** How often the loudness is noted while recording. */
export const WAVE_EVERY_MS = 60;

const QUIET = 0.06;

/** A bar's height from 0 to 1. Speech sits low on a straight scale, so quiet sounds are lifted to be seen. */
export function barHeight(level: number): number {
  return Math.max(QUIET, Math.min(1, Math.sqrt(Math.max(0, level)) * 1.15));
}

/** The whole recording as one row of bars: the loudest moment in each stretch. */
export function waveOf(levels: readonly number[]): number[] {
  return Array.from({ length: WAVE_BARS }, (_, index) => {
    const from = Math.floor((index * levels.length) / WAVE_BARS);
    const to = Math.max(from + 1, Math.floor(((index + 1) * levels.length) / WAVE_BARS));
    return barHeight(Math.max(0, ...levels.slice(from, to)));
  });
}
