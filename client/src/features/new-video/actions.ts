"use server";

import { z } from "zod";

import type { SuggestedAudience } from "@/features/generate-form/audience";
import { goApi, isGoApiConfigured } from "@/lib/go-api/client";
import { isPassingReadFailure } from "@/lib/go-api/read-failure";
import { jobResponse } from "@/lib/go-api/schemas";

export type AnalysisResult =
  | { readonly status: "ok"; readonly job: { readonly id: string; readonly state: string; readonly stage: string | null; readonly progress: number; readonly analysis: AnalysisContent | null; readonly error: string | null; readonly sourceMediaId?: string } }
  | { readonly status: "unconfigured" }
  | { readonly status: "error"; readonly message: string; readonly code?: string }
  /** The read itself failed (the API was slow or asleep); the job carries on and the wait tries again. */
  | { readonly status: "unread" };

export interface AnalysedScene {
  readonly visual: string;
  readonly action: string;
  readonly start?: number;
  readonly end?: number;
  readonly shot: string;
  readonly camera: string;
  /** The shot as an order to whoever films the new one. Empty on analyses made before it was asked for. */
  readonly filmIt?: string;
  readonly presenter: string;
  readonly says: string;
  readonly transition: string;
}

export interface AnalysisContent {
  readonly summary: string;
  readonly hook: string;
  readonly mood: string;
  readonly style: string;
  readonly pacing: string;
  readonly voiceover: string;
  readonly whyItWorks: string;
  /**
   * `start` and `end` are seconds into the video; absent on analyses read before they were kept.
   * The camera details are empty on analyses made before they were asked for.
   */
  readonly scenes: readonly AnalysedScene[];
  /** How the camera is handled and how the presenter carries themselves across the video. */
  readonly cameraStyle: string;
  readonly presenterStyle: string;
  /** Who holds the camera while the person is seen. Empty on older analyses, or when nobody is. */
  readonly filmedBy: "self" | "other" | "";
  /** The length of the video in seconds, 0 when unknown. */
  readonly seconds: number;
  /** Our stored copy of the video, which the video model copies the moves of. Absent for YouTube and older analyses. */
  readonly referenceMediaId?: string;
  /** People heard talking; 0 when nobody speaks or on older analyses. */
  readonly speakers: number;
  /** Absent on analyses made before the audience was suggested. */
  readonly audience: SuggestedAudience | null;
}

const analysisContentSchema = z.object({
  summary: z.string().catch(""),
  hook: z.string().catch(""),
  mood: z.string().catch(""),
  style: z.string().catch(""),
  pacing: z.string().catch(""),
  voiceover: z.string().catch(""),
  why_it_works: z.string().catch(""),
  scenes: z
    .array(
      z
        .object({
          visual: z.string().catch(""),
          action: z.string().catch(""),
          start_seconds: z.number().min(0).optional().catch(undefined),
          end_seconds: z.number().min(0).optional().catch(undefined),
          shot: z.string().catch("").default(""),
          camera: z.string().catch("").default(""),
          film_it: z.string().catch("").default(""),
          presenter: z.string().catch("").default(""),
          says: z.string().catch("").default(""),
          transition: z.string().catch("").default(""),
        })
        .catch({ visual: "", action: "", shot: "", camera: "", film_it: "", presenter: "", says: "", transition: "" }),
    )
    .catch([]),
  speakers: z.number().int().min(0).catch(0).default(0),
  camera_style: z.string().catch("").default(""),
  presenter_style: z.string().catch("").default(""),
  filmed_by: z.enum(["self", "other", ""]).catch("").default(""),
  duration_seconds: z.number().min(0).catch(0).default(0),
  audience: z
    .object({
      gender: z.enum(["any", "female", "male"]).catch("any"),
      age_min: z.number().int().catch(18),
      age_max: z.number().int().catch(65),
      interests: z.array(z.string()).catch([]),
    })
    .nullable()
    .optional()
    .catch(null),
});

function toContent(raw: z.infer<typeof analysisContentSchema>, referenceMediaId: string | undefined): AnalysisContent {
  return {
    summary: raw.summary,
    hook: raw.hook,
    mood: raw.mood,
    style: raw.style,
    pacing: raw.pacing,
    voiceover: raw.voiceover,
    whyItWorks: raw.why_it_works,
    scenes: raw.scenes.map((scene) => ({
      visual: scene.visual,
      action: scene.action,
      shot: scene.shot,
      camera: scene.camera,
      filmIt: scene.film_it,
      presenter: scene.presenter,
      says: scene.says,
      transition: scene.transition,
      ...(scene.start_seconds !== undefined && scene.end_seconds !== undefined ? { start: scene.start_seconds, end: scene.end_seconds } : {}),
    })),
    speakers: raw.speakers,
    cameraStyle: raw.camera_style,
    presenterStyle: raw.presenter_style,
    filmedBy: raw.filmed_by,
    seconds: raw.duration_seconds,
    ...(referenceMediaId ? { referenceMediaId } : {}),
    audience: raw.audience
      ? { gender: raw.audience.gender, ageMin: raw.audience.age_min, ageMax: raw.audience.age_max, interests: raw.audience.interests }
      : null,
  };
}

const startSchema = z
  .object({
    url: z.string().trim().max(2000).optional(),
    mediaId: z.string().uuid().optional(),
    notes: z.string().trim().max(1000).optional(),
    clipStart: z.number().min(0).max(600).optional(),
    clipEnd: z.number().min(0).max(600).optional(),
    idempotencyKey: z.string().min(8).max(128),
  })
  .refine((value) => Boolean(value.url) || Boolean(value.mediaId));

/**
 * Queues an analysis and reads its current state, including the result. A
 * previewed link is sent as the stored file it became, so it is not downloaded
 * a second time.
 */
export async function startAnalysis(input: z.input<typeof startSchema>): Promise<AnalysisResult> {
  const parsed = startSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: "Paste a video link first." };
  if (!isGoApiConfigured()) return { status: "unconfigured" };

  const { url, mediaId, notes, clipStart, clipEnd, idempotencyKey } = parsed.data;
  const clip = clipStart !== undefined && clipEnd !== undefined ? { clip_start: clipStart, clip_end: clipEnd } : {};
  const created = await goApi("/api/v1/analyses", jobResponse, {
    method: "POST",
    body: mediaId ? { media_id: mediaId, url, notes, ...clip } : { url, notes, ...clip },
    headers: { "Idempotency-Key": idempotencyKey },
  });
  if (!created.ok) return { status: "error", message: created.message, code: created.code };
  return analysisResult(created.data.data);
}

export async function readAnalysis(jobId: string): Promise<AnalysisResult> {
  if (!z.string().uuid().safeParse(jobId).success) return { status: "error", message: "That analysis could not be found." };
  if (!isGoApiConfigured()) return { status: "unconfigured" };
  const result = await goApi(`/api/v1/jobs/${jobId}`, jobResponse);
  if (!result.ok) return isPassingReadFailure(result.status) ? { status: "unread" } : { status: "error", message: result.message };
  return analysisResult(result.data.data);
}

function analysisResult(job: z.infer<typeof jobResponse>["data"]): AnalysisResult {
  const raw = (job.result ?? {})["analysis"];
  const parsed = raw === undefined ? null : analysisContentSchema.safeParse(raw);
  const source = z.object({ media_id: z.string().uuid() }).safeParse((job.result ?? {})["source"]);
  const content = parsed && parsed.success ? toContent(parsed.data, source.success ? source.data.media_id : undefined) : null;
  return {
    status: "ok",
    job: {
      id: job.id,
      state: job.status,
      stage: job.stage ?? null,
      progress: job.progress,
      analysis: content,
      error: job.error ?? null,
      ...(source.success ? { sourceMediaId: source.data.media_id } : {}),
    },
  };
}
