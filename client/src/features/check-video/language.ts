import { inCharacters } from "../generate-form/words-in.ts";

/** The languages a video can be asked for in. The video model is known to speak each of them. */
export const LANGUAGES = ["English", "Chinese", "Indonesian", "Spanish"] as const;

/**
 * The language of a new video: the one its idea is written in, and English when
 * in doubt. A reference video or an asset in Chinese never makes the video
 * Chinese on its own.
 */
export function languageFor(read: string, idea: string): string {
  const name = read.trim();
  if (/chinese|mandarin/iu.test(name)) return inCharacters(idea) ? "Chinese" : "English";
  if (/malay|melayu/iu.test(name)) return "Malay";
  if (/indonesia/iu.test(name)) return "Indonesian";
  return !/^\p{L}[\p{L} ]{2,19}$/u.test(name) ? "English" : name.charAt(0).toUpperCase() + name.slice(1);
}

/** What the script writer is told, every time it writes or changes the words. */
export function languageRule(language: string): string {
  const name = language.trim() || "English";
  return `Every spoken word is in ${name === "Chinese" ? "Mandarin Chinese, in simplified characters" : name}. What happens on screen is written in English.`;
}
