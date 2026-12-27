"use client";

import { cn } from "@/lib/utils";

import { CAPTION_FONTS, fontFamily, type CaptionFontId } from "../../core/caption-look.ts";
import { isKeyWord } from "../../core/key-words.ts";

const TILE = "flex h-10 cursor-pointer items-center justify-center rounded-lg border bg-canvas text-ink focus-visible:outline-2 focus-visible:outline-primary";
const PICKED = "border-primary";
const IDLE = "border-hairline hover:border-ink-soft";

/** Every caption font as a tile, its name written in its own letters. `none` adds a first tile that clears the choice. */
export function FontGrid({ label, value, none, onPick }: { label: string; value: CaptionFontId | undefined; none?: string; onPick: (font: CaptionFontId | undefined) => void }) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-3 gap-1.5">
      {none ? (
        <button type="button" aria-pressed={value === undefined} onClick={() => onPick(undefined)} className={cn(TILE, "text-xs text-ink-soft", value === undefined ? PICKED : IDLE)}>
          {none}
        </button>
      ) : null}
      {CAPTION_FONTS.map((font) => (
        <button
          key={font.id}
          type="button"
          aria-pressed={value === font.id}
          onClick={() => onPick(font.id)}
          style={{ fontFamily: fontFamily(font.id), fontWeight: font.weight }}
          className={cn(TILE, "text-[15px] leading-none", value === font.id ? PICKED : IDLE)}
        >
          {font.label}
        </button>
      ))}
    </div>
  );
}

/** The caption's words as pills. Pressing one makes it a key word, or an ordinary word again. */
export function KeyWordPills({ text, keywords, onToggle }: { text: string; keywords: Readonly<Record<string, string>> | undefined; onToggle: (word: string) => void }) {
  const words = text.split(/\s+/u).filter((word) => word !== "");
  if (words.length === 0) return null;
  return (
    <div role="group" aria-label="Key words" className="flex flex-wrap gap-1.5">
      {words.map((word, index) => {
        const colour = isKeyWord(keywords, word);
        return (
          <button
            key={`${index}:${word}`}
            type="button"
            aria-pressed={colour !== null}
            onClick={() => onToggle(word)}
            style={colour ? { borderColor: colour } : undefined}
            className={cn("h-7 cursor-pointer rounded-full border px-2.5 text-xs focus-visible:outline-2 focus-visible:outline-primary", colour ? "bg-cloud font-semibold text-ink" : "border-hairline text-ink-soft hover:text-ink")}
          >
            {word}
          </button>
        );
      })}
    </div>
  );
}
