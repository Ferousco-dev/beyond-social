"use client";

import { useRef } from "react";

import { useLoad } from "@/lib/hooks/use-load";

import { quoteScene, readPrices } from "@/lib/parallel-calls/calls";

import { isFootage, partSeconds, planShots, type Shot } from "./long-video";
import { mostPartsCost } from "./part-cost";
import { LENGTHS, LONG_LENGTHS } from "./pacing";
import { tourCost } from "./part-cost";
import { tourOf, tourParts } from "./tour";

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
): Promise<number | null> {
  const quotes = await Promise.all(
    partSeconds(totalSeconds).map((seconds) =>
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
  shots: readonly Shot[] = [],
): number | null {
  const presets = useSceneQuotes(sound);
  const exact = useLoad(
    () => clipQuote(seconds, sound, shots),
    `${seconds}:${sound}:${shotsKey(shots)}`,
  );
  if (exact.status === "done") return exact.value;
  return splitsIntoParts(seconds, shots) ? null : (presets[seconds] ?? null);
}

/** What the lines on the check page cost: each clip at its own length, with sound when someone speaks in it. */
export async function linesQuote(lines: readonly { readonly seconds: number; readonly says: string }[], sound: boolean, tour: boolean): Promise<number | null> {
  if (tour) {
    const rates = await readPrices().catch(() => null);
    const talks = lines.filter((line) => line.says.trim() !== "").map((line) => line.seconds);
    return tourCost(talks, 0, { talkSecond: rates?.["talking_photo_second"], voice: rates?.["speech_thousand_chars"], watch: 0 });
  }
  const quotes = await Promise.all(lines.map((line) => cachedSceneQuote(line.seconds, sound || line.says.trim() !== "")));
  return quotes.reduce<number | null>((sum, quote) => (sum === null || quote === null ? null : sum + quote), 0);
}

/** Whether the video is made as several parts: long, several shots, or the person's own footage. */
export function splitsIntoParts(seconds: number, shots: readonly Shot[]): boolean {
  return seconds > 15 || shots.length > 1 || shots.some(isFootage);
}

/** Names the shots for a cache key: the same pictures and footage give the same price. */
export function shotsKey(shots: readonly Shot[]): string {
  return shots.map((shot) => `${shot.mediaId}/${shot.footageSeconds ?? ""}${shot.person ? "/person" : ""}`).join(",");
}

/**
 * What a clip video costs: only the AI clips are paid for, never the person's
 * own footage. When the planner may give parts words (`mayTalk`), each part is
 * priced at the most it can cost: a clip the person speaks in with its sound
 * on, or a voice with a plain or lip-synced clip. The real charge is never above this. A person talking
 * over their own footage pays for the talking and the voice only.
 */
export async function clipQuote(seconds: number, sound: boolean, shots: readonly Shot[], mayTalk = false): Promise<number | null> {
  if (!splitsIntoParts(seconds, shots)) return cachedSceneQuote(seconds, sound);
  const tour = tourOf(shots);
  if (tour) {
    const rates = await readPrices().catch(() => null);
    const talks = tourParts(tour).filter((part) => part.over).map((part) => part.seconds);
    return tourCost(talks, tour.footage.length, { talkSecond: rates?.["talking_photo_second"], voice: rates?.["speech_thousand_chars"], watch: rates?.["video_analysis"] });
  }
  const parts = planShots(seconds, shots).filter((part) => !part.footage);
  const quotes = await Promise.all(parts.map((part) => cachedSceneQuote(part.seconds, sound)));
  if (quotes.some((quote) => quote === null)) return null;
  const scenes = quotes.map((quote) => quote ?? 0);
  if (!mayTalk) return scenes.reduce((sum, quote) => sum + quote, 0);
  const prices = await readPrices().catch(() => null);
  const talkSecond = prices?.["talking_photo_second"];
  const voice = prices?.["speech_thousand_chars"];
  if (talkSecond === undefined || voice === undefined) return null;
  const speaking = sound ? quotes : await Promise.all(parts.map((part) => cachedSceneQuote(part.seconds, true)));
  if (speaking.some((quote) => quote === null)) return null;
  return mostPartsCost(scenes, parts.map((part) => part.seconds), talkSecond, voice, speaking.map((quote) => quote ?? 0));
}

