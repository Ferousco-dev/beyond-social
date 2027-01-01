import { speedOf } from "./find.ts";
import { pickKeyWords } from "./key-words.ts";
import { MIN_DURATION, type CaptionStyle, type Item, type Project } from "./types.ts";

export interface SpokenWord {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

type Media = Extract<Item, { kind: "video" | "audio" }>;
type CaptionItem = Extract<Item, { kind: "caption" }>;

const MAX_WORDS = 6;
const MAX_SECONDS = 2.6;
const BREAK_GAP = 0.6;
const SENTENCE_END = /[.!?]["')]?$/;
/** A caption never flashes by faster than this. */
const MIN_CAPTION = 0.4;

/** The property-tour look: a few big words at a time in the middle of the frame, key words in colour. */
export const DEFAULT_CAPTION_STYLE: CaptionStyle = { preset: "pop", color: "#ffffff", highlight: "#ffd400", size: 112, y: 0.6 };

/** The look captions have, or will have once they are made: that of the first one, or else the one picked before. */
export function captionLook(project: Project): CaptionStyle {
  const first = project.tracks.flatMap((track) => track.items).find((item) => item.kind === "caption");
  return first?.kind === "caption" ? first.style : (project.captionStyle ?? DEFAULT_CAPTION_STYLE);
}

/** The first moment a caption is fully on screen, nearest to a time. Null when there are none. */
export function captionMoment(project: Project, near: number): number | null {
  const captions = project.tracks.flatMap((track) => track.items).filter((item) => item.kind === "caption");
  if (captions.some((item) => near >= item.start && near < item.start + item.duration)) return near;
  const distance = (item: Item): number => Math.min(Math.abs(item.start - near), Math.abs(item.start + item.duration - near));
  const best = captions.reduce<Item | null>((most, item) => (most && distance(most) <= distance(item) ? most : item), null);
  return best ? best.start + Math.min(0.3, best.duration / 2) : null;
}

/**
 * Turns the words spoken in a clip into caption items on the timeline.
 *
 * Word times are measured in the source media. Only the part of the source the
 * clip actually plays (after trimming) is kept, and each time is moved to where
 * that moment sits on the timeline. Words are grouped into short phrases that
 * break at sentence ends, pauses, or when a phrase gets long.
 */
export function captionsFromWords(words: readonly SpokenWord[], clip: Media, newId: () => string, style: CaptionStyle = DEFAULT_CAPTION_STYLE): CaptionItem[] {
  // A clip plays `duration * speed` seconds of its source, and a word that far into
  // the source lands `1 / speed` as far along the timeline.
  const speed = speedOf(clip);
  const from = clip.trimIn;
  const to = clip.trimIn + clip.duration * speed;
  const onTimeline = (source: number): number => (source - from) / speed + clip.start;
  const inside = words
    .filter((w) => w.end > from && w.start < to)
    .map((w) => ({ text: w.text, start: onTimeline(Math.max(w.start, from)), end: onTimeline(Math.min(w.end, to)) }))
    .filter((w) => w.end > w.start);

  const clipEnd = clip.start + clip.duration;
  const phrases: (typeof inside)[] = [];
  for (const word of inside) {
    const current = phrases.at(-1);
    const last = current?.at(-1);
    const wantsNew = !current || !last || word.start - last.end > BREAK_GAP || current.length >= MAX_WORDS || word.end - current[0]!.start > MAX_SECONDS || SENTENCE_END.test(last.text);
    const room = !current || (word.start - current[0]!.start >= MIN_DURATION && clipEnd - word.start >= MIN_DURATION);
    if (wantsNew && room) phrases.push([word]);
    else current!.push(word);
  }

  const keywords = style.preset === "pop" && !style.keywords ? pickKeyWords(inside.map((w) => w.text)) : style.keywords;
  const styled = keywords && Object.keys(keywords).length > 0 ? { ...style, keywords } : style;
  return phrases.flatMap((phrase, index) => {
    const start = phrase[0]!.start;
    const next = phrases[index + 1]?.[0]?.start;
    const natural = phrase.at(-1)!.end;
    const held = Math.max(natural, Math.min(next ?? natural + 0.3, natural + 0.5), start + MIN_CAPTION);
    const duration = Math.min(held, next ?? Infinity, clipEnd) - start;
    if (duration < MIN_DURATION) return [];
    return [
      {
        kind: "caption" as const,
        id: newId(),
        start,
        duration,
        text: phrase.map((w) => w.text).join(" "),
        words: phrase.map((w) => ({ text: w.text, start: Math.min(w.start - start, duration), end: Math.min(w.end - start, duration) })),
        style: styled,
      },
    ];
  });
}

type Words = NonNullable<CaptionItem["words"]>;

/**
 * The words to draw for a caption or text, each with when it starts and ends relative to the item.
 *
 * The text is what the person sees and edits, so it always decides the words. Word timings from
 * speech are kept where they still fit: the same number of words keep their own times, and a
 * rewrite with a different count is spread over the same stretch, so the highlight still moves
 * with the voice. Plain text is split into words so a long line can wrap.
 */
export function spokenWords(item: Extract<Item, { kind: "caption" | "text" }>): readonly SpokenWord[] {
  const texts = item.text.trim().split(/\s+/u).filter((word) => word !== "");
  const timed = item.kind === "caption" ? item.words ?? [] : [];
  if (timed.length === 0) return texts.map((text) => ({ text, start: 0, end: item.duration }));
  if (texts.length === timed.length) return texts.map((text, i) => ({ text, start: timed[i]!.start, end: timed[i]!.end }));
  const from = timed[0]!.start;
  const span = Math.max(timed.at(-1)!.end - from, 0);
  const weights = texts.map((text) => Array.from(text).length + 1);
  const total = weights.reduce((sum, w) => sum + w, 0);
  let at = from;
  return texts.map((text, i) => {
    const length = (span * weights[i]!) / total;
    const word = { text, start: at, end: at + length };
    at += length;
    return word;
  });
}

/**
 * Word timings after a caption's start moves by `shift` seconds and it lasts `duration`.
 * Words that no longer show are dropped; none left means none at all.
 */
export function fitWords(words: Words | undefined, shift: number, duration: number): Words | undefined {
  if (!words) return undefined;
  const kept = words
    .map((w) => ({ text: w.text, start: Math.max(w.start - shift, 0), end: Math.min(w.end - shift, duration) }))
    .filter((w) => w.end > 0 && w.start < duration && w.end > w.start);
  return kept.length > 0 ? kept : undefined;
}
