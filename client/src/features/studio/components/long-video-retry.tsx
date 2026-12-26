"use client";

import Link from "next/link";
import { useRef, useState } from "react";

import { readSwaps } from "@/features/asset-library/fix";
import { useBalance } from "@/features/billing/live-balance";
import { mostPartsCost } from "@/features/generate-form/part-cost";
import { cachedSceneQuote } from "@/features/generate-form/scene-quotes";
import { readPrices } from "@/lib/parallel-calls/calls";

import { missingParts, retryLongVideo, retryQuestion, shortOfCredits } from "../core/long-retry.ts";
import { type LongPart } from "../core/types.ts";
import { withSwaps } from "../core/part-fix.ts";
import { mediaRef } from "../lib/media-ref";
import { useStudio } from "../store/editor-store";

/** The most the missing parts can cost: each clip at its length, plus a voice and lip-sync where a part has words. */
async function retryCost(parts: readonly LongPart[], sound: boolean): Promise<number | null> {
  const quotes = await Promise.all(parts.map((part) => cachedSceneQuote(part.seconds, sound)));
  if (quotes.some((quote) => quote === null)) return null;
  const scenes = quotes.map((quote) => quote ?? 0);
  const spoken = parts.flatMap((part, index) => ((part.says ?? "") !== "" ? [index] : []));
  const silent = scenes.reduce((sum, scene, index) => (spoken.includes(index) ? sum : sum + scene), 0);
  if (spoken.length === 0) return silent;
  const prices = await readPrices().catch(() => null);
  const talkSecond = prices?.["talking_photo_second"];
  const voice = prices?.["speech_thousand_chars"];
  if (talkSecond === undefined || voice === undefined) return null;
  const speaking = await Promise.all(spoken.map((index) => cachedSceneQuote(parts[index]?.seconds ?? 0, true)));
  if (speaking.some((quote) => quote === null)) return null;
  return silent + mostPartsCost(spoken.map((index) => scenes[index] ?? 0), spoken.map((index) => parts[index]?.seconds ?? 0), talkSecond, voice, speaking.map((quote) => quote ?? 0));
}

/** Sets the failed video going again in one edit, and lifts the half-made clips it replaces off the timeline. */
function beginRetry(): boolean {
  const store = useStudio.getState();
  const generation = store.history.present.generation;
  const retry = generation ? retryLongVideo({ ...generation, ...(generation.parts && store.projectId ? { parts: withSwaps(generation.parts, readSwaps(store.projectId)) } : {}) }, () => crypto.randomUUID(), Date.now()) : null;
  if (!retry) return false;
  const gone = new Set(retry.dropped.map(mediaRef));
  store.edit((project) => ({
    ok: true,
    value: {
      ...project,
      generation: retry.generation,
      tracks: project.tracks.map((track) => ({ ...track, items: track.items.filter((item) => !("src" in item) || !gone.has(item.src)) })),
    },
  }));
  return true;
}

/** "Try again" for a long video that stopped: says what the missing parts cost, then makes only those. */
export function LongVideoRetry({ parts, sound, onStart, cost = retryCost }: { parts: readonly LongPart[]; sound: boolean; onStart: () => void; cost?: typeof retryCost }) {
  const balance = useBalance();
  const [credits, setCredits] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const pressed = useRef(false);
  const missing = missingParts(parts);
  if (missing.length === 0) return null;

  async function ask(): Promise<void> {
    if (checking) return;
    setChecking(true);
    setProblem(null);
    try {
      const quoted = await cost(missing, sound);
      if (quoted === null) setProblem("Could not check the cost. Try again in a moment.");
      else setCredits(quoted);
    } catch {
      setProblem("Could not check the cost. Try again in a moment.");
    } finally {
      setChecking(false);
    }
  }

  function start(): void {
    if (pressed.current) return;
    pressed.current = true;
    if (beginRetry()) onStart();
  }

  const short = credits === null ? null : shortOfCredits(credits, balance);
  return (
    <div className="mt-2 flex flex-col items-start gap-2">
      {credits === null ? (
        <button type="button" disabled={checking} onClick={() => void ask()} className="btn btn-secondary btn-md">
          {checking ? "Checking…" : "Try again"}
        </button>
      ) : short ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span role="alert">{short}</span>
          <Link href="/dashboard/settings/billing" className="btn btn-secondary btn-md">
            Get credits
          </Link>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>{retryQuestion(missing.length, credits, missing.some((part) => (part.says ?? "") !== ""))}</span>
          <button type="button" onClick={start} className="btn btn-primary btn-md">
            Try again
          </button>
          <button type="button" onClick={() => setCredits(null)} className="btn btn-secondary btn-md">
            Cancel
          </button>
        </div>
      )}
      {problem ? (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
