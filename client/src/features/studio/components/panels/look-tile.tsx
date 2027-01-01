"use client";

import { type CaptionStyle, type Item } from "../../core/types.ts";
import { whenCaptionFontsLoad } from "../../lib/caption-fonts";
import { drawCaption } from "../../lib/draw-caption";

const WIDTH = 168;
const HEIGHT = 84;

/** Two words drawn the way the video will draw them, so each look is seen before it is picked. */
export function LookTile({ style }: { style: CaptionStyle }) {
  const draw = (canvas: HTMLCanvasElement): void => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#5b5a57";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const words: Item = {
      kind: "caption",
      id: "look",
      start: 0,
      duration: 2,
      text: "Look here",
      words: [{ text: "Look", start: 0, end: 0.5 }, { text: "here", start: 0.5, end: 1 }],
      style: { ...style, size: 27, x: 0.5, y: 0.5, animation: "none", keyScale: 1, keywords: style.preset === "pop" ? { here: style.highlight ?? "#ffd400" } : undefined },
    };
    drawCaption(ctx, words, { width: WIDTH, height: HEIGHT }, 0.7);
  };
  return (
    <canvas
      ref={(canvas) => {
        if (!canvas) return;
        draw(canvas);
        return whenCaptionFontsLoad(() => draw(canvas));
      }}
      width={WIDTH}
      height={HEIGHT}
      aria-hidden
      className="w-full rounded-md"
    />
  );
}
