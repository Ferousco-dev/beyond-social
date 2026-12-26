import { referenceVideoUrl } from "@/features/new-video/copy-actions";
import { findMoves, keepMoves } from "@/lib/parallel-calls/calls";

import { type Track } from "./track";

const LONGEST_READ_MS = 5 * 60 * 1000;

const reads = new Map<string, Promise<string | null>>();

function readTrack(url: string): Promise<Track | null> {
  return new Promise((resolve) => {
    const worker = new Worker(new URL("./read.worker.ts", import.meta.url), { type: "module" });
    const finish = (track: Track | null): void => {
      window.clearTimeout(timer);
      worker.terminate();
      resolve(track);
    };
    const timer = window.setTimeout(() => finish(null), LONGEST_READ_MS);
    worker.onmessage = (event: MessageEvent<Track | null>) => finish(event.data);
    worker.onerror = () => finish(null);
    worker.postMessage(url);
  });
}

async function read(mediaId: string): Promise<string | null> {
  const found = await findMoves(mediaId);
  if (found) return found;
  const url = await referenceVideoUrl(mediaId);
  const track = url ? await readTrack(url) : null;
  return track ? keepMoves(mediaId, track) : null;
}

/**
 * The stick figure of a reference: its body and hand movement and nothing
 * else, read here in the browser. Null when it could not be read; the video is
 * then made from the words. One reading a reference, however often it is asked for.
 */
export function movesOf(mediaId: string): Promise<string | null> {
  const running = reads.get(mediaId);
  if (running) return running;
  const started = read(mediaId)
    .catch(() => null)
    .then((moves) => {
      if (moves === null) reads.delete(mediaId);
      return moves;
    });
  reads.set(mediaId, started);
  return started;
}

/** The same, but no longer than `ms`, for someone who is waiting. */
export function movesWithin(mediaId: string, ms: number): Promise<string | null> {
  return Promise.race([movesOf(mediaId), new Promise<null>((resolve) => window.setTimeout(() => resolve(null), ms))]);
}
