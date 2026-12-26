import "server-only";

import { readBalance } from "@/features/billing/balance-actions";
import { readPrices } from "@/features/billing/price-actions";
import { createLibraryAsset } from "@/features/asset-library/actions";
import { findMoves, keepMoves } from "@/features/moves/actions";
import { saveProject, saveProjectPoster } from "@/features/studio/actions";
import {
  adoptMusicTrack,
  adoptVideo,
  adoptVoice,
  askAssistant,
  longVideoStatus,
  musicStatus,
  previewScene,
  quoteScene,
  sceneStatus,
  transcribeVideo,
  voiceStatus,
  watchClip,
} from "@/features/studio/assist-actions";
import { resolveMediaUrls } from "@/features/studio/media-actions";

/**
 * The server calls a page may make side by side. Next.js runs server actions
 * one at a time per tab, so a slow one (copying a finished clip can take
 * minutes) held up every save and check behind it. These run over a plain
 * request instead, each on its own. Each one still checks its own input and
 * signs in as the person, exactly as before. Anything not listed is refused.
 */
export const PARALLEL_CALLS = {
  saveProject,
  saveProjectPoster,
  readBalance,
  readPrices,
  resolveMediaUrls,
  sceneStatus,
  musicStatus,
  voiceStatus,
  adoptVoice,
  longVideoStatus,
  adoptVideo,
  adoptMusicTrack,
  askAssistant,
  watchClip,
  transcribeVideo,
  previewScene,
  quoteScene,
  findMoves,
  keepMoves,
  createLibraryAsset,
} as const;

export type ParallelCalls = typeof PARALLEL_CALLS;
export type ParallelCallName = keyof ParallelCalls;

export function isParallelCall(name: unknown): name is ParallelCallName {
  return typeof name === "string" && Object.hasOwn(PARALLEL_CALLS, name);
}
