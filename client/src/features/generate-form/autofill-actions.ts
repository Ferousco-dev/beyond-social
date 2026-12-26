"use server";

import { z } from "zod";

import { goApi, isGoApiConfigured } from "@/lib/go-api/client";

import { MAX_IDEA } from "./types";

const briefSchema = z.object({
  title: z.string(),
  objective: z.string(),
  purpose: z.string(),
  audience: z.object({ gender: z.enum(["any", "female", "male"]), ages: z.array(z.string()), interests: z.array(z.string()) }),
  product: z.string(),
  language: z.string(),
  platform: z.string(),
  seconds: z.number().int(),
  visual_style: z.string(),
  environment: z.string(),
  content_kind: z.string(),
  hook: z.string(),
  scenes: z.string(),
  dialogue: z.string(),
  continuity: z.string().default(""),
  shots: z
    .array(z.object({ seconds: z.number().int(), beat: z.string(), framing: z.string(), action: z.string(), says: z.string() }))
    .nullable()
    .default([])
    .transform((shots) => shots ?? []),
  openings: z
    .array(z.object({ hook: z.string(), action: z.string(), says: z.string() }))
    .nullable()
    .default([])
    .transform((openings) => openings ?? []),
  tone: z.string(),
  cta: z.string(),
  speaker_mode: z.enum(["single", "conversation"]),
  face_asset_id: z.string(),
  voice_asset_id: z.string(),
  product_asset_id: z.string(),
  environment_asset_id: z.string(),
  first_frame_media_id: z.string().default(""),
  seen: z
    .array(z.object({ media_id: z.string(), kind: z.string(), about: z.string() }))
    .nullable()
    .default([])
    .transform((seen) => seen ?? []),
});
export type Brief = z.infer<typeof briefSchema>;

export type AutofillResult = { readonly ok: true; readonly brief: Brief } | { readonly ok: false; readonly message: string; readonly code?: string };

/**
 * Asks the AI to fill the whole form from a sentence or two, capped per hour by
 * the server. `attachments` are uploaded photos or videos it looks at first;
 * `hookKind` is how the video opens, empty for the AI's pick. `seriesId` makes
 * it the next episode of that series, written from the story so far. The same
 * `key` gets the same answer back, charged once. `assets` are the saved files in
 * this video, so only the notes of the assets they come from are read.
 */
export async function autofillVideo(idea: string, seconds = 0, attachments: readonly string[] = [], hookKind = "", seriesId = "", key = "", assets: readonly string[] = []): Promise<AutofillResult> {
  const text = idea.trim();
  if (text === "" || text.length > MAX_IDEA) return { ok: false, message: "Describe your video in a sentence or two." };
  if (!isGoApiConfigured()) return { ok: false, message: "This is not available right now. Fill it in yourself." };
  const result = await goApi("/api/v1/compose/brief", z.object({ data: briefSchema }), {
    method: "POST",
    ...(z.string().uuid().safeParse(key).success ? { headers: { "Idempotency-Key": key } } : {}),
    body: { idea: text, ...(seconds > 0 ? { seconds } : {}), ...(attachments.length > 0 ? { attachments } : {}), ...(hookKind ? { hook_kind: hookKind } : {}), ...(z.string().uuid().safeParse(seriesId).success ? { series_id: seriesId } : {}), ...(assets.length > 0 ? { asset_ids: assets } : {}) },
    timeoutMs: attachments.length > 0 ? 120_000 : 60_000,
  });
  if (result.ok) return { ok: true, brief: result.data.data };
  return { ok: false, message: result.status === 404 ? "This is not available right now. Fill it in yourself." : result.message, code: result.code };
}
