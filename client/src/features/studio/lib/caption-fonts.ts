import { CAPTION_FONTS } from "../core/caption-look.ts";

let loading: Promise<void> | null = null;
const waiting = new Set<() => void>();

/**
 * Brings the caption fonts into the page, once. A canvas draws in a fallback font until the real
 * one is in, so the editor loads them as it opens and an export waits for them before its first
 * frame. A font that fails to load is skipped: its captions fall back and nothing else stops.
 */
export function loadCaptionFonts(): Promise<void> {
  if (typeof document === "undefined") return Promise.resolve();
  loading ??= Promise.allSettled(
    CAPTION_FONTS.map(async (font) => {
      const face = new FontFace(font.family, `url(/fonts/captions/${font.file}.woff2)`, { weight: String(font.weight) });
      document.fonts.add(await face.load());
    }),
  ).then(() => {
    for (const tell of waiting) tell();
  });
  return loading;
}

/** Calls back once the fonts are in, so a paused preview can be drawn again in them. Returns how to stop waiting. */
export function whenCaptionFontsLoad(tell: () => void): () => void {
  waiting.add(tell);
  void loadCaptionFonts();
  return () => {
    waiting.delete(tell);
  };
}
