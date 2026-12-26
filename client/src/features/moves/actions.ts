"use server";

import { z } from "zod";

import { goApi, isGoApiConfigured } from "@/lib/go-api/client";

import { type Track } from "./track";

const mediaResponse = z.object({ data: z.object({ id: z.string().uuid() }) });
const idSchema = z.string().uuid();
const trackSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  fps: z.number().positive(),
  frames: z.array(z.array(z.number().int().min(-1).max(1000))).min(1),
});
const DRAW_MS = 150_000;

/** The stick figure already drawn from the person's own reference, or null. */
export async function findMoves(mediaId: string): Promise<string | null> {
  if (!idSchema.safeParse(mediaId).success || !isGoApiConfigured()) return null;
  const found = await goApi(`/api/v1/media/${mediaId}/moves`, mediaResponse);
  return found.ok ? found.data.data.id : null;
}

/** Has the movement read from a reference drawn and kept. The server checks the points again and draws them itself. */
export async function keepMoves(mediaId: string, track: Track): Promise<string | null> {
  const parsed = trackSchema.safeParse(track);
  if (!idSchema.safeParse(mediaId).success || !parsed.success || !isGoApiConfigured()) return null;
  const kept = await goApi(`/api/v1/media/${mediaId}/moves`, mediaResponse, { method: "POST", body: parsed.data, timeoutMs: DRAW_MS });
  return kept.ok ? kept.data.data.id : null;
}
