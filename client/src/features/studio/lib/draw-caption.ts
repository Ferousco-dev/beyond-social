import { entranceAt, fontString, type CaptionAnimation } from "../core/caption-look.ts";
import { spokenWords } from "../core/captions.ts";
import { keyOf } from "../core/key-words.ts";
import { popAt } from "../core/pop.ts";
import { type CaptionStyle, type Item, type Project } from "../core/types.ts";

type Caption = Extract<Item, { kind: "caption" | "text" }>;

const MAX_WIDTH = 0.9;
const LINE_HEIGHT = 1.25;
const POP_LINE_HEIGHT = 1.1;

/** One word, measured in the font and size it will be drawn in. */
interface Placed {
  readonly text: string;
  readonly width: number;
  readonly index: number;
  readonly font: string;
  readonly size: number;
  readonly key: boolean;
}

/** Fills lines greedily until a word would pass the maximum width. */
function wrap(words: readonly Placed[], maxWidth: number, space: number): Placed[][] {
  const lines: Placed[][] = [[]];
  let used = 0;
  for (const word of words) {
    const line = lines.at(-1)!;
    if (line.length > 0 && used + space + word.width > maxWidth) {
      lines.push([word]);
      used = word.width;
    } else {
      line.push(word);
      used += (line.length > 1 ? space : 0) + word.width;
    }
  }
  return lines;
}

/** Black or white, whichever reads better on a given colour. */
function readableOn(hex: string): string {
  const value = Number.parseInt(hex.slice(1), 16);
  const luminance = (0.299 * ((value >> 16) & 255) + 0.587 * ((value >> 8) & 255) + 0.114 * (value & 255)) / 255;
  return luminance > 0.6 ? "#111111" : "#ffffff";
}

/** Position and size set by keyframes, which take the place of the item's own while they apply. */
export interface CaptionMotion {
  readonly x?: number;
  readonly y?: number;
  readonly scale: number;
}

/**
 * The font of the plain words. A caption with a font chosen is set in it; one saved before fonts
 * existed keeps the look its preset always had.
 */
function plainFont(style: CaptionStyle, px: number): string {
  const preset = style.preset ?? "classic";
  if (style.font || preset === "pop") return fontString(style.font, px);
  return `${preset === "minimal" ? 600 : 800} ${px}px Inter, system-ui, sans-serif`;
}

/** Measures each word in its own font: key words may be bigger, in capitals and in another font. */
function place(ctx: CanvasRenderingContext2D, texts: readonly string[], first: number, style: CaptionStyle, px: number): Placed[] {
  const keywords = style.keywords ?? {};
  const plain = plainFont(style, px);
  return texts.map((raw, offset) => {
    const key = keyOf(raw) in keywords;
    const size = key ? px * (style.keyScale ?? 1) : px;
    const font = key ? (style.keyFont ? fontString(style.keyFont, size) : plainFont(style, size)) : plain;
    const text = style.uppercase || (key && style.keyCaps) ? raw.toUpperCase() : raw;
    ctx.font = font;
    return { text, width: ctx.measureText(text).width, index: first + offset, font, size, key };
  });
}

export function drawCaption(ctx: CanvasRenderingContext2D, item: Caption, project: Project, time: number, motion: CaptionMotion = { scale: 1 }): void {
  const { width, height } = ctx.canvas;
  const style = item.style;
  const preset = style.preset ?? "classic";
  const pop = preset === "pop";
  const px = style.size * motion.scale * (height / project.height);
  const highlight = style.highlight ?? "#ffd400";
  const keywords = style.keywords ?? {};
  const local = time - item.start;
  const words = spokenWords(item);
  const timed = item.kind === "caption" && (item.words?.length ?? 0) > 0;
  let active = -1;
  if (timed) {
    words.forEach((w, i) => {
      if (local >= w.start) active = i;
    });
  }

  let from = 0;
  let to = words.length;
  let since = local;
  if (pop && timed) {
    const shown = popAt(words, local);
    if (!shown) return;
    ({ from, to, since } = shown);
  }
  const animation: CaptionAnimation = style.animation ?? (pop ? "pop" : "none");
  const entrance = entranceAt(animation, since);

  const placed = place(ctx, words.slice(from, to).map((w) => w.text), from, style, px);
  ctx.font = plainFont(style, px);
  const space = ctx.measureText(" ").width;
  const lines = wrap(placed, width * MAX_WIDTH, space);
  const heights = lines.map((line) => Math.max(px, ...line.map((w) => w.size)) * (pop ? POP_LINE_HEIGHT : LINE_HEIGHT));
  const cx = (motion.x ?? style.x ?? 0.5) * width;
  const cy = (motion.y ?? style.y) * height;
  let y = cy - heights.reduce((sum, h) => sum + h, 0) / 2;
  let lettersLeft = entrance.letters ?? Number.POSITIVE_INFINITY;

  ctx.save();
  ctx.globalAlpha *= entrance.alpha;
  const alpha = ctx.globalAlpha;
  ctx.translate(cx, cy + entrance.drop * px);
  ctx.scale(entrance.scale, entrance.scale);
  ctx.translate(-cx, -cy);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";

  lines.forEach((line, row) => {
    const lineHeight = heights[row]!;
    const total = line.reduce((sum, w) => sum + w.width, 0) + space * (line.length - 1);
    const middle = y + lineHeight / 2;
    y += lineHeight;
    let x = cx - total / 2;
    if (preset === "box") {
      ctx.fillStyle = "rgba(0,0,0,0.72)";
      ctx.beginPath();
      ctx.roundRect(x - px * 0.35, middle - lineHeight / 2, total + px * 0.7, lineHeight, px * 0.22);
      ctx.fill();
    }
    for (const word of line) {
      if (lettersLeft <= 0) break;
      const text = word.text.slice(0, lettersLeft);
      lettersLeft -= word.text.length;
      const current = word.index === active;
      ctx.font = word.font;
      if (preset === "pill" && current) {
        ctx.fillStyle = highlight;
        ctx.beginPath();
        ctx.roundRect(x - px * 0.18, middle - lineHeight * 0.46, word.width + px * 0.36, lineHeight * 0.92, px * 0.22);
        ctx.fill();
      }
      const outline = style.outline ?? (preset === "classic" || preset === "karaoke" ? "#000000" : null);
      if (outline) {
        ctx.globalAlpha = alpha * (style.outline ? 1 : 0.85);
        ctx.lineWidth = word.size * 0.16;
        ctx.strokeStyle = outline;
        ctx.strokeText(text, x, middle);
        ctx.globalAlpha = alpha;
      }
      if (pop) {
        ctx.shadowColor = "rgba(0,0,0,0.55)";
        ctx.shadowBlur = word.size * 0.22;
        ctx.shadowOffsetY = word.size * 0.05;
      }
      if (preset === "minimal") {
        ctx.shadowColor = "rgba(0,0,0,0.6)";
        ctx.shadowBlur = px * 0.2;
      }
      ctx.fillStyle = preset === "karaoke" && current ? highlight : preset === "pill" && current ? readableOn(highlight) : (keywords[keyOf(word.text)] ?? style.color);
      ctx.fillText(text, x, middle);
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      x += word.width + space;
    }
  });
  ctx.restore();
}
