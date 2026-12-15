"use client";

import { useRef } from "react";

import { useLoad } from "@/lib/hooks/use-load";

import { quoteScene } from "@/features/studio/assist-actions";

import { partSeconds } from "./long-video";
import { LENGTHS, LONG_LENGTHS } from "./pacing";

/**
 * Prices change rarely, so one answer per length serves a few minutes and
 * every step that shows a cost reads it without waiting again. It is not kept
 * for the whole visit, so a price or model an admin changes shows up soon.
 */
const QUOTE_TTL_MS = 5 * 60 * 1000;
const cache = new Map<
  string,
  { readonly at: number; readonly quote: Promise<number | null> }
>();

export function cachedSceneQuote(
  seconds: number,
  sound = false,
): Promise<number | null> {
  const id = `${seconds}:${sound}`;
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < QUOTE_TTL_MS) return hit.quote;
  const pending = quoteScene(seconds, sound).catch(() => null);
  cache.set(id, { at: Date.now(), quote: pending });
  // A failed quote is not kept, so the next look asks again.
  void pending.then((credits) => {
    if (credits === null) cache.delete(id);
  });
  return pending;
}

/** A long video costs the sum of its clips, each quoted at its own length. */
export async function cachedLongQuote(
  totalSeconds: number,
  sound = false,
  pictures = 1,
): Promise<number | null> {
  const quotes = await Promise.all(
    partSeconds(totalSeconds, pictures).map((seconds) =>
      cachedSceneQuote(seconds, sound),
    ),
  );
  return quotes.some((quote) => quote === null)
    ? null
    : quotes.reduce<number>((sum, quote) => sum + (quote ?? 0), 0);
}

const NO_QUOTES: Readonly<Record<number, number | null>> = {};

/** Every offered length's quote, asked for together; one that fails is null. */
async function allQuotes(
  sound: boolean,
): Promise<Readonly<Record<number, number | null>>> {
  const lengths = [...LENGTHS, ...LONG_LENGTHS];
  const credits = await Promise.all(
    lengths.map((length) =>
      length > 15
        ? cachedLongQuote(length, sound)
        : cachedSceneQuote(length, sound),
    ),
  );
  return Object.fromEntries(
    lengths.map((length, i) => [length, credits[i] ?? null]),
  );
}

/** The credit cost of every offered length, fetched together in the background. Switching sound keeps the last prices on screen until the new ones arrive. */
export function useSceneQuotes(
  sound = false,
): Readonly<Record<number, number | null>> {
  const quotes = useLoad(() => allQuotes(sound), String(sound));
  const shown = useRef(NO_QUOTES);
  if (quotes.status === "done") shown.current = quotes.value;
  return shown.current;
}

/** The cost of exactly this length, custom ones included; the preset prices show while it loads. */
export function useLengthQuote(
  seconds: number,
  sound = false,
  pictures = 1,
): number | null {
  const presets = useSceneQuotes(sound);
  const split = seconds > 15 || pictures > 1;
  const exact = useLoad(
    () =>
      split
        ? cachedLongQuote(seconds, sound, pictures)
        : cachedSceneQuote(seconds, sound),
    `${seconds}:${sound}:${pictures}`,
  );
  if (exact.status === "done") return exact.value;
  return pictures > 1 ? null : (presets[seconds] ?? null);
}
