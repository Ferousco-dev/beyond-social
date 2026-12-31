import { BOX_LENGTHS } from "./start-video.ts";

/** What an idea puts in the box: the words, the length and the video it follows. */
export interface BoxIdea {
  readonly wish: string;
  readonly seconds: number;
  readonly link?: string;
}

/** The box length closest to the one an idea asks for. */
export function nearestLength(seconds: number): number {
  return BOX_LENGTHS.reduce<number>((best, length) => (Math.abs(length - seconds) < Math.abs(best - seconds) ? length : best), BOX_LENGTHS[0]);
}

/** One of the week's ideas, ready to be made. */
export function boxIdea(idea: { readonly idea: string; readonly seconds?: number; readonly example?: { readonly url: string } | undefined }): BoxIdea {
  return { wish: directed(idea.idea), seconds: nearestLength(idea.seconds || 30), ...(idea.example ? { link: idea.example.url } : {}) };
}

/** What an idea does to the reference in the box. One that came with another idea goes with it; one the person added stays unless the new idea brings its own. */
export function referenceFor(link: string | undefined, shown: string | null, broughtBy: string | null): "add" | "remove" | "keep" {
  if (link) return link === shown ? "keep" : "add";
  return shown === null || shown === broughtBy ? "remove" : "keep";
}

export const VOICE = "How I sound: short sentences, warm and sure, like telling a friend. Never say stunning, dream home, nestled, must-see or hidden gem.";
export const TRUTH = "Use only what is in my notes and what the photos show. If a price, size or distance is not there, leave it out.";

/** A short idea made into a full brief: how it opens, moves, sounds and ends. */
function directed(idea: string): string {
  return [
    idea.trim().slice(0, 500),
    "Opening, first 3 seconds: one line that stops the scroll, a true detail or a question. No hello, no introduction.",
    "Middle: every picture changes with a new point. Say what it means for daily life, not what anyone can already see.",
    "Ending: back to me. One clear thing to do next.",
    VOICE,
    TRUTH,
  ].join("\n\n");
}
