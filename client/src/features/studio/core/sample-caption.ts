import { captionLook } from "./captions.ts";
import { type CaptionStyle, type Item, type Project } from "./types.ts";

export const SAMPLE_ID = "sample-caption";
const WORDS = ["This", "is", "how", "your", "captions", "look"] as const;
const WORD_SECONDS = 0.4;
/** One round of the sample, with a rest at the end before it starts again. */
export const SAMPLE_SECONDS = WORDS.length * WORD_SECONDS + 0.8;

type Caption = Extract<Item, { kind: "caption" }>;

/** A caption in the picked look, for showing it before any are made. */
export function sampleCaption(style: CaptionStyle): Caption {
  return {
    kind: "caption",
    id: SAMPLE_ID,
    start: 0,
    duration: SAMPLE_SECONDS,
    text: WORDS.join(" "),
    words: WORDS.map((text, i) => ({ text, start: i * WORD_SECONDS, end: (i + 1) * WORD_SECONDS })),
    style: style.preset === "pop" ? { ...style, keywords: style.keywords ?? { captions: style.highlight ?? "#ffd400" } } : style,
  };
}

/** The sample to draw on the video, or nothing once the video has captions of its own. */
export function sampleFor(project: Project): Caption | null {
  return project.tracks.some((track) => track.items.some((item) => item.kind === "caption")) ? null : sampleCaption(captionLook(project));
}
