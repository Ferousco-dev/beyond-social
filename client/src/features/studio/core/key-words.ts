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
 * and the features people buy a home for. Each gets the next colour, so ideas stay apart. A name
 * of several words, or a number with its unit, shares one colour. Picks are kept a few words apart,
 * names and numbers a little closer than features, so colour still stands out.
 */
export function pickKeyWords(words: readonly string[]): Record<string, string> {
  const picked: Record<string, string> = {};
  let colour = 0;
  let sinceLast = 3;
  let joinsNext = false;
  words.forEach((word, index) => {
    sinceLast += 1;
    const key = keyOf(word);
    const startsSentence = index === 0 || /[.!?]["')]?$/.test(words[index - 1] ?? "");
    const isName = !startsSentence && /^\p{Lu}/u.test(word.replace(/^[^\p{L}]+/u, "")) && key !== "i";
    const isNumber = /\d/.test(key);
    const current = KEY_WORD_COLOURS[(colour - 1 + KEY_WORD_COLOURS.length) % KEY_WORD_COLOURS.length]!;
    if (joinsNext && key !== "" && (isName || UNITS.has(key))) {
      if (!(key in picked)) picked[key] = current;
      joinsNext = isName && !/[,.!?;:]$/.test(word);
      sinceLast = 0;
      return;
    }
    joinsNext = false;
    if (key === "" || key in picked) return;
    if (((isNumber || isName) && sinceLast >= 2) || (PROPERTY_WORDS.has(key) && sinceLast >= 3)) {
      picked[key] = KEY_WORD_COLOURS[colour % KEY_WORD_COLOURS.length]!;
      colour += 1;
      sinceLast = 0;
      joinsNext = (isName || isNumber) && !/[,.!?;:]$/.test(word);
    }
  });
  return picked;
}

/** Words that belong with the number before them, as in "5 minutes" or "3 bedrooms". */
const UNITS = new Set(["minutes", "minute", "mins", "min", "km", "m", "sqft", "sq", "bedrooms", "bedroom", "rooms", "room", "storeys", "floors", "years", "k", "million"]);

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

/** The colour a word is drawn in as a key word, or null when it is an ordinary word. */
export function isKeyWord(keywords: Readonly<Record<string, string>> | undefined, word: string): string | null {
  return keywords?.[keyOf(word)] ?? null;
}

/** Makes a word a key word in the colour given, or an ordinary word again if it already was one. */
export function toggleKeyWord(keywords: Readonly<Record<string, string>> | undefined, word: string, colour: string): Record<string, string> {
  const key = keyOf(word);
  if (key === "") return { ...keywords };
  if (keywords && key in keywords) return Object.fromEntries(Object.entries(keywords).filter(([k]) => k !== key));
  return { ...keywords, [key]: colour };
}
