import { captionsFromWords, DEFAULT_CAPTION_STYLE, type SpokenWord } from "./captions.ts";
import { type CaptionStyle, type Item } from "./types.ts";

/** Speech rarely starts on the first frame or runs to the last one. */
const LEAD = 0.15;
const TAIL = 0.25;

/**
 * When each word of a known script is said in a clip of a known length. The
 * words were written before the clip was made, so nothing has to listen to
 * it: each word takes a share of the time by its length, as speech does.
 */
export function spokenWords(says: string, seconds: number): SpokenWord[] {
  const words = says.trim().split(/\s+/u).filter((word) => word !== "");
  const room = seconds - LEAD - TAIL;
  if (words.length === 0 || room <= 0) return [];
  const weight = (word: string): number => Array.from(word).length + 2;
  const total = words.reduce((sum, word) => sum + weight(word), 0);
  let at = LEAD;
  return words.map((text) => {
    const length = (weight(text) / total) * room;
    const word = { text, start: at, end: at + length };
    at += length;
    return word;
  });
}

/** Captions for a clip whose words are already known, placed where the clip sits on the timeline. */
export function scriptCaptions(says: string, clip: { readonly start: number; readonly duration: number }, newId: () => string, style: CaptionStyle = DEFAULT_CAPTION_STYLE): Extract<Item, { kind: "caption" }>[] {
  const whole = { kind: "audio" as const, id: "script", src: "script", start: clip.start, duration: clip.duration, trimIn: 0, sourceDuration: clip.duration, volume: 1 };
  return captionsFromWords(spokenWords(says, clip.duration), whole, newId, style);
}
