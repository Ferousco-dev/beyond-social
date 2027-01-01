import { maxWords } from "../../generate-form/review-plan.ts";
import { wordsIn } from "../../generate-form/words-in.ts";

export const MIN_SCENE_SECONDS = 3;
export const MAX_SCENE_SECONDS = 15;

/** How long a new clip runs so its words can all be said: what was asked for, or longer when they need it. */
export function secondsToSay(says: string, asked: number): number {
  const words = wordsIn(says);
  let seconds = Math.min(MAX_SCENE_SECONDS, Math.max(MIN_SCENE_SECONDS, asked));
  while (seconds < MAX_SCENE_SECONDS && words > maxWords(seconds, true)) seconds += 1;
  return seconds;
}

/** The most words this clip can hold, when it has more than that; null when they fit. */
export function tooManyWords(says: string, seconds: number): number | null {
  const most = maxWords(seconds, true);
  return wordsIn(says) > most ? most : null;
}
