import { type ServerLongVideo } from "./server-long-video.ts";

/** How far the person's own voice has got across the clips of a long video. */
export interface VoiceProgress {
  readonly cloning: number;
  readonly done: number;
  /** The bar's fill, from 0 to 100. It never sits empty, so it reads as working. */
  readonly percent: number;
}

const START_PERCENT = 8;

/** Counts the clips still getting the person's voice and the ones that have it. */
export function voiceProgress(video: ServerLongVideo | null): VoiceProgress {
  const parts = video?.parts ?? [];
  const cloning = parts.filter((part) => part.voice === "cloning").length;
  const done = parts.filter((part) => part.voice === "done").length;
  const total = cloning + done;
  const percent = total === 0 ? 0 : Math.max(START_PERCENT, Math.round((done / total) * 100));
  return { cloning, done, percent };
}

/** The saved clips whose own voice is ready, so each can be loaded again with it. */
export function ownVoiceClips(video: ServerLongVideo): string[] {
  return video.parts.flatMap((part) => (part.voice === "done" && part.media_id !== undefined ? [part.media_id] : []));
}
