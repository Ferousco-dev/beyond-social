/** Bright colours for key words, one per idea, as property-tour captions use them. */
export const KEY_WORD_COLOURS = ["#3ddc84", "#4fc3f7", "#ffa726", "#ffd54f"] as const;

const PROPERTY_WORDS = new Set([
  "bedroom", "bedrooms", "bathroom", "bathrooms", "pool", "balcony", "view", "views", "kitchen", "living", "dining",
  "downstairs", "mrt", "school", "schools", "park", "freehold", "condo", "penthouse", "landed", "sqft", "price",
  "minutes", "mins", "walk", "spacious", "corner", "unblocked", "renovated", "new",
]);

/** A word as captions compare it: lower case, without the punctuation around it. */
export function keyOf(word: string): string {
  return word.toLowerCase().replace(/^[^\p{L}\p{N}$]+|[^\p{L}\p{N}%]+$/gu, "");
}

/**
 * The words worth colouring in a script: numbers and prices, names in the middle of a sentence,
 * and the features people buy a home for. Each gets the next colour, so ideas stay apart. At most
 * one in every few words is picked, so colour still stands out.
 */
export function pickKeyWords(words: readonly string[]): Record<string, string> {
  const picked: Record<string, string> = {};
  let colour = 0;
  let sinceLast = 3;
  words.forEach((word, index) => {
    sinceLast += 1;
    const key = keyOf(word);
    if (key === "" || key in picked) return;
    const startsSentence = index === 0 || /[.!?]["')]?$/.test(words[index - 1] ?? "");
    const isNumber = /\d/.test(key);
    const isName = !startsSentence && /^\p{Lu}/u.test(word.replace(/^[^\p{L}]+/u, "")) && key !== "i";
    if ((isNumber || isName || PROPERTY_WORDS.has(key)) && sinceLast >= 3) {
      picked[key] = KEY_WORD_COLOURS[colour % KEY_WORD_COLOURS.length]!;
      colour += 1;
      sinceLast = 0;
    }
  });
  return picked;
}

/** Colours the words or phrases named, keeping colours already set for other words. */
export function colourWords(current: Record<string, string> | undefined, phrases: string, colour: string): Record<string, string> {
  const next = { ...current };
  for (const phrase of phrases.split(",")) {
    for (const word of phrase.trim().split(/\s+/u)) {
      const key = keyOf(word);
      if (key !== "") next[key] = colour;
    }
  }
  return next;
}
