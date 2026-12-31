const CHARACTERS = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu;
const WIDE_MARKS = /[\u3000-\u303f\uff00-\uff65]/gu;

/** How many words long a text is to say. Chinese has no spaces, so about two of its characters count as one word, the same as the server counts. */
export function wordsIn(text: string): number {
  const characters = text.match(CHARACTERS)?.length ?? 0;
  const rest = text.replace(CHARACTERS, " ").replace(WIDE_MARKS, " ").trim();
  return (rest === "" ? 0 : rest.split(/\s+/u).length) + Math.ceil(characters / 2);
}

/** Whether a text is written in Chinese characters. */
export function inCharacters(text: string): boolean {
  return (text.match(/\p{Script=Han}/gu)?.length ?? 0) > 0;
}
