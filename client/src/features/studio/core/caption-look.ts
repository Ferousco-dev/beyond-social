/**
 * The fonts a caption can be set in. Each is one small file under /fonts/captions, free to use
 * (SIL Open Font Licence). The family carries a prefix so it never clashes with a font the
 * person happens to have installed.
 */
export const CAPTION_FONTS = [
  { id: "rounded", label: "Rounded", family: "Caption Rounded", weight: 900, file: "nunito" },
  { id: "heavy", label: "Heavy", family: "Caption Heavy", weight: 400, file: "archivo-black" },
  { id: "tall", label: "Tall", family: "Caption Tall", weight: 400, file: "anton" },
  { id: "poster", label: "Poster", family: "Caption Poster", weight: 400, file: "bebas-neue" },
  { id: "comic", label: "Comic", family: "Caption Comic", weight: 400, file: "bangers" },
  { id: "cartoon", label: "Cartoon", family: "Caption Cartoon", weight: 400, file: "luckiest-guy" },
  { id: "marker", label: "Marker", family: "Caption Marker", weight: 400, file: "permanent-marker" },
  { id: "script", label: "Script", family: "Caption Script", weight: 400, file: "pacifico" },
  { id: "hand", label: "Hand", family: "Caption Hand", weight: 700, file: "caveat" },
  { id: "serif", label: "Serif", family: "Caption Serif", weight: 900, file: "playfair-display" },
] as const;

export type CaptionFont = (typeof CAPTION_FONTS)[number];
export type CaptionFontId = CaptionFont["id"];

export const CAPTION_FONT_IDS = CAPTION_FONTS.map((font) => font.id) as unknown as readonly [CaptionFontId, ...CaptionFontId[]];

/** How a caption's words arrive on screen. */
export const CAPTION_ANIMATIONS = ["pop", "bounce", "slide", "fade", "type", "none"] as const;
export type CaptionAnimation = (typeof CAPTION_ANIMATIONS)[number];

/** How much bigger key words can be drawn than the words around them. */
export const KEY_SCALES = [1, 1.3, 1.6] as const;

/** Seconds a group of words takes to arrive. */
export const ENTRANCE_SECONDS = 0.18;
/** Letters a typed caption writes each second. */
export const TYPE_RATE = 28;

const FALLBACK = "ui-rounded, system-ui, sans-serif";

/** The font a caption with no font chosen is drawn in. */
export const DEFAULT_CAPTION_FONT: CaptionFontId = "rounded";

/** The canvas font string for a caption font at a size in pixels. An unknown font reads as the default. */
export function fontString(id: string | undefined, px: number): string {
  const font = CAPTION_FONTS.find((f) => f.id === id) ?? CAPTION_FONTS[0];
  return `${font.weight} ${px}px '${font.family}', ${FALLBACK}`;
}

/** The CSS family of a caption font, for showing its name in its own letters. */
export function fontFamily(id: string | undefined): string {
  const font = CAPTION_FONTS.find((f) => f.id === id) ?? CAPTION_FONTS[0];
  return `'${font.family}', ${FALLBACK}`;
}

export interface Entrance {
  /** Size against the resting size. */
  readonly scale: number;
  /** 0 is invisible, 1 is fully shown. */
  readonly alpha: number;
  /** How far below its resting place the text sits, in text heights. */
  readonly drop: number;
  /** How many letters are written so far; null when every letter shows. */
  readonly letters: number | null;
}

const RESTING: Entrance = { scale: 1, alpha: 1, drop: 0, letters: null };

const easeOut = (t: number): number => 1 - (1 - t) ** 3;
/** Runs a little past the end and settles back, like something landing. */
const overshoot = (t: number): number => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

/**
 * Where a group of words is in its arrival, `since` seconds after it started. Every animation
 * ends at rest, so a paused frame after the arrival always shows the plain caption.
 */
export function entranceAt(animation: CaptionAnimation | undefined, since: number): Entrance {
  const kind = animation ?? "pop";
  if (kind === "none" || since < 0) return RESTING;
  if (kind === "type") return { ...RESTING, letters: Math.floor(since * TYPE_RATE) + 1 };
  const t = Math.min(1, since / ENTRANCE_SECONDS);
  if (t >= 1) return RESTING;
  const eased = easeOut(t);
  switch (kind) {
    case "pop":
      return { ...RESTING, scale: 0.8 + 0.2 * eased, alpha: Math.min(1, 0.4 + eased) };
    case "bounce":
      return { ...RESTING, scale: 0.5 + 0.5 * overshoot(t), alpha: Math.min(1, t * 3) };
    case "slide":
      return { ...RESTING, drop: 0.6 * (1 - eased), alpha: eased };
    case "fade":
      return { ...RESTING, alpha: t };
  }
}

/** The words as far as they are typed: whole words before the cursor, the one being written cut short. */
export function typedWords(words: readonly string[], letters: number | null): string[] {
  if (letters === null) return [...words];
  const shown: string[] = [];
  let left = letters;
  for (const word of words) {
    if (left <= 0) break;
    shown.push(word.slice(0, left));
    left -= word.length;
  }
  return shown;
}
