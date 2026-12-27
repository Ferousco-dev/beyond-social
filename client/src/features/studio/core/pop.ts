import { type SpokenWord } from "./captions.ts";

/** The most words a pop caption shows at once. */
export const POP_WORDS = 3;
/** How long a new group of words takes to pop in, in seconds. */
export const POP_IN = 0.12;
const SENTENCE_END = /[.!?,;:]["')]?$/;

/** Splits a caption's words into the small groups that pop in one after another. */
export function popGroups(words: readonly SpokenWord[]): { readonly from: number; readonly to: number; readonly start: number }[] {
  const groups: { from: number; to: number; start: number }[] = [];
  words.forEach((word, index) => {
    const current = groups.at(-1);
    const previous = words[index - 1];
    if (!current || current.to - current.from >= POP_WORDS || (previous && SENTENCE_END.test(previous.text))) groups.push({ from: index, to: index + 1, start: word.start });
    else current.to = index + 1;
  });
  return groups;
}

/**
 * Which words show at a moment of the caption and how far they have popped in (0 to 1). Before
 * the first word is said the first group shows, so a paused frame is never empty.
 */
export function popAt(words: readonly SpokenWord[], local: number): { readonly from: number; readonly to: number; readonly grow: number; readonly since: number } | null {
  const groups = popGroups(words);
  if (groups.length === 0) return null;
  const current = groups.filter((group) => group.start <= local).at(-1) ?? groups[0]!;
  const since = Math.max(0, local - current.start);
  return { from: current.from, to: current.to, grow: Math.min(1, since / POP_IN), since };
}
