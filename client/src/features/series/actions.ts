"use server";

import { z } from "zod";

import { goApi, isGoApiConfigured } from "@/lib/go-api/client";

import { MAX_EPISODE_NOTE, MAX_SERIES_NAME, seriesSchema, type Series } from "./types";

const idSchema = z.string().uuid();

/** The person's series. A server without series yet, or one that is down, answers with none. */
export async function listSeries(): Promise<readonly Series[]> {
  if (!isGoApiConfigured()) return [];
  const result = await goApi("/api/v1/series", z.object({ data: z.array(seriesSchema) }));
  return result.ok ? result.data.data : [];
}

/** Starts a series from a name and the look its cast was drawn with. Null when it could not be saved. */
export async function createSeries(name: string, look: string, aspectRatio: string): Promise<Series | null> {
  const parsed = z
    .object({ name: z.string().trim().min(1).max(MAX_SERIES_NAME), look: z.string().trim().min(1).max(300), aspectRatio: z.enum(["9:16", "16:9", "1:1"]) })
    .safeParse({ name, look, aspectRatio });
  if (!parsed.success || !isGoApiConfigured()) return null;
  const result = await goApi("/api/v1/series", z.object({ data: seriesSchema.partial({ episodes: true }) }), {
    method: "POST",
    body: { name: parsed.data.name, look: parsed.data.look, aspect_ratio: parsed.data.aspectRatio },
  });
  return result.ok ? { ...result.data.data, episodes: result.data.data.episodes ?? 0 } : null;
}

/** Records a started video as the series' next episode. The video's key makes it count once. */
export async function addEpisode(seriesId: string, key: string, note: string): Promise<boolean> {
  const parsed = z.object({ seriesId: idSchema, key: idSchema, note: z.string().trim().min(1).max(MAX_EPISODE_NOTE) }).safeParse({ seriesId, key, note });
  if (!parsed.success || !isGoApiConfigured()) return false;
  const result = await goApi(`/api/v1/series/${parsed.data.seriesId}/episodes`, z.object({ data: z.object({ number: z.number().int() }) }), {
    method: "POST",
    body: { key: parsed.data.key, summary: parsed.data.note },
  });
  return result.ok;
}
