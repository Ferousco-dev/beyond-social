"use server";

import { MAX_VOICE_CHARS } from "./core/voiceover.ts";
import { z } from "zod";

import { goApi } from "@/lib/go-api/client";
import { jobResponse, wordsResponse } from "@/lib/go-api/schemas";


import { operationSchema, type Operation } from "./core/assist.ts";
import { type SpokenWord } from "./core/captions.ts";
import { handoverBody, serverLongVideoSchema, type ServerLongVideo } from "./core/server-long-video.ts";
import { projectGenerationSchema } from "./core/types.ts";

export type AssistResult =
  | { readonly ok: true; readonly reply: string; readonly operations: readonly Operation[]; readonly remember: string }
  | { readonly ok: false; readonly message: string; readonly code?: string };

export type TranscribeResult =
  | { readonly ok: true; readonly words: readonly SpokenWord[] }
  | { readonly ok: false; readonly message: string; readonly code?: string };

const askSchema = z.object({
  message: z.string().trim().min(1).max(1000),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(1000) })).max(10),
  state: z.string().max(24_000),
  projectId: z.string().uuid().optional(),
});

const assistResponse = z.object({ data: z.object({ reply: z.string(), operations: z.array(operationSchema), remember: z.string() }) });

export async function askAssistant(input: z.input<typeof askSchema>): Promise<AssistResult> {
  const parsed = askSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Write a short message to the assistant." };
  const result = await goApi("/api/v1/editor/assist", assistResponse, { method: "POST", body: { message: parsed.data.message, history: parsed.data.history, state: parsed.data.state, project_id: parsed.data.projectId } });
  if (!result.ok) return { ok: false, message: result.message, code: result.code };
  return { ok: true, reply: result.data.data.reply, operations: result.data.data.operations, remember: result.data.data.remember };
}

const urlSchema = z.string().url().startsWith("https://");

/** Listens to a video's speech and returns each word with its time. Costs credits. */
export async function transcribeVideo(url: string): Promise<TranscribeResult> {
  if (!urlSchema.safeParse(url).success) return { ok: false, message: "That video cannot be captioned." };
  // Generous: the server downloads the video and Gemini listens to all of it.
  const result = await goApi("/api/v1/editor/transcribe", wordsResponse, { method: "POST", body: { url }, timeoutMs: 120_000 });
  if (!result.ok) return { ok: false, message: result.message, code: result.code };
  return { ok: true, words: result.data.data.words };
}

const notesResponse = z.object({
  data: z.object({
    summary: z.string(),
    speech: z.string(),
    scenes: z.array(z.object({ start: z.number(), end: z.number(), description: z.string() })),
  }),
});

export type WatchResult = { readonly ok: true; readonly notes: string } | { readonly ok: false; readonly message: string; readonly code?: string };

/** Has the assistant watch one video, and returns what it saw as plain text. Costs credits. */
export async function watchClip(url: string): Promise<WatchResult> {
  if (!urlSchema.safeParse(url).success) return { ok: false, message: "That clip cannot be watched yet." };
  const result = await goApi("/api/v1/editor/watch", notesResponse, { method: "POST", body: { url }, timeoutMs: 120_000 });
  if (!result.ok) return { ok: false, message: result.message, code: result.code };
  const { summary, speech, scenes } = result.data.data;
  const lines = scenes.map((s) => `${s.start.toFixed(1)}-${s.end.toFixed(1)}s: ${s.description}`);
  return { ok: true, notes: [summary, ...lines, speech ? `Said: ${speech}` : ""].filter(Boolean).join("\n") };
}

const quoteResponse = z.object({ data: z.object({ credits: z.number() }) });

/** The credits a clip costs. A clip with sound is priced higher, so say when it has one. */
export async function quoteScene(seconds: number, sound = false): Promise<number | null> {
  const result = await goApi(`/api/v1/editor/scenes/quote?seconds=${Math.round(seconds)}${sound ? "&sound=1" : ""}`, quoteResponse);
  return result.ok ? result.data.data.credits : null;
}

/** Seconds of the same video still to be made after this start, so the whole of it is checked before any of it is paid for. */
const restSchema = z.object({ clipSeconds: z.number().int().min(0), talkSeconds: z.number().int().min(0) });

function restBody(rest: z.output<typeof restSchema> | undefined): Record<string, number> {
  return rest ? { rest_clip_seconds: rest.clipSeconds, rest_talk_seconds: rest.talkSeconds } : {};
}

const sceneSchema = z.object({
  prompt: z.string().trim().min(1).max(2500),
  seconds: z.number().int().min(3).max(15),
  key: z.string().min(8).max(64),
  aspectRatio: z.enum(["9:16", "16:9", "1:1"]).default("9:16"),
  sound: z.boolean().default(false),
  notifyEmail: z.boolean().default(false),
  rest: restSchema.optional(),
  imageMediaId: z.string().uuid().optional(),
  /** The picked person's photo, kept in every shot. */
  personMediaId: z.string().uuid().optional(),
  /** A recording of that person, so the words said in the clip are in their voice. */
  voiceMediaId: z.string().uuid().optional(),
  /** More of the person's own pictures of the place this clip shows. */
  placeMediaIds: z.array(z.string().uuid()).max(8).optional(),
  /** What a clip the person checked shows: them talking, or a saved picture with their voice over it. */
  onScreen: z.enum(["person", "place"]).optional(),
  /** Who holds the phone for the whole clip: the person, or someone standing back. */
  filmedBy: z.enum(["self", "other", "reference"]).optional(),
  /** What the words are said in, as an English name. */
  language: z.string().max(40).optional(),
  /** How the clip is filmed and how the person talks in it, in their own words. */
  camera: z.string().trim().max(400).optional(),
  manner: z.string().trim().max(400).optional(),
  /** The video whose movement the clip follows, and where its short piece begins, in seconds. */
  referenceMediaId: z.string().uuid().optional(),
  referenceStart: z.number().min(0).max(600).optional(),
  /** Who is on camera and where, the same for every part of a long video. */
  look: z.string().trim().max(300).optional(),
  /** The planned cuts of the clip, each with its own description and length; sent instead of one prompt. */
  shots: z
    .array(z.object({ prompt: z.string().trim().min(1).max(500), seconds: z.number().int().min(1).max(12) }))
    .min(2)
    .max(5)
    .optional(),
});

const shownSceneSchema = sceneSchema.omit({ key: true, notifyEmail: true, rest: true });

function sceneBody({ aspectRatio, sound, imageMediaId, personMediaId, voiceMediaId, placeMediaIds, onScreen, filmedBy, camera, manner, referenceMediaId, referenceStart, ...body }: z.output<typeof shownSceneSchema>): Record<string, unknown> {
  return {
    ...body,
    aspect_ratio: aspectRatio,
    sound,
    ...(imageMediaId ? { image_media_id: imageMediaId } : {}),
    ...(personMediaId ? { person_media_id: personMediaId } : {}),
    ...(personMediaId && voiceMediaId ? { voice_media_id: voiceMediaId } : {}),
    ...(personMediaId && placeMediaIds && placeMediaIds.length > 0 ? { place_media_ids: placeMediaIds } : {}),
    ...(personMediaId && onScreen ? { on_screen: onScreen } : {}),
    ...(personMediaId && onScreen === "person" && filmedBy ? { filmed_by: filmedBy } : {}),
    ...(personMediaId && onScreen && camera ? { camera } : {}),
    ...(personMediaId && onScreen === "person" && manner ? { manner } : {}),
    ...(referenceMediaId ? { reference_media_id: referenceMediaId, reference_start: referenceStart ?? 0 } : {}),
  };
}

const sentResponse = z.object({
  data: z.object({
    model: z.string(),
    prompt: z.string(),
    seconds: z.number(),
    aspect_ratio: z.string(),
    resolution: z.string(),
    sound: z.boolean(),
    image_media_ids: z.array(z.string()),
    voice_media_id: z.string(),
    reference_media_id: z.string().default(""),
    reference_start: z.number().default(0),
    reference_seconds: z.number().default(0),
    camera: z.string().default(""),
    manner: z.string().default(""),
  }),
});

export type SentClip = z.infer<typeof sentResponse>["data"];

/** What a checked clip will send to the video model, word for word. Nothing is made or paid for. */
export async function previewScene(input: z.input<typeof shownSceneSchema>): Promise<SentClip | null> {
  const parsed = shownSceneSchema.safeParse(input);
  if (!parsed.success) return null;
  const result = await goApi("/api/v1/editor/scenes/preview", sentResponse, { method: "POST", body: sceneBody(parsed.data) });
  return result.ok ? result.data.data : null;
}

export type SceneStart = { readonly ok: true; readonly jobId: string } | { readonly ok: false; readonly message: string; readonly code?: string };

/** Starts making a new scene. This spends the user's credits, so it only runs after they confirm. */
export async function startScene(input: z.input<typeof sceneSchema>): Promise<SceneStart> {
  const parsed = sceneSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Describe the scene in a sentence or two." };
  const { key, notifyEmail, rest, ...scene } = parsed.data;
  const result = await goApi("/api/v1/editor/scenes", jobResponse, {
    method: "POST",
    headers: { "Idempotency-Key": key },
    body: { ...sceneBody(scene), notify_email: notifyEmail, ...restBody(rest) },
  });
  return result.ok ? { ok: true, jobId: result.data.data.id } : { ok: false, message: result.message, code: result.code };
}

export type SceneStatus =
  | { readonly state: "working" }
  | { readonly state: "done"; readonly url: string; readonly seconds: number | null }
  | { readonly state: "failed"; readonly message: string }
  | { readonly state: "error"; readonly message: string };

export async function sceneStatus(jobId: string): Promise<SceneStatus> {
  if (!z.string().uuid().safeParse(jobId).success) return { state: "failed", message: "That scene could not be found." };
  const result = await goApi(`/api/v1/jobs/${jobId}`, jobResponse);
  if (!result.ok) return { state: "error", message: result.message };
  const job = result.data.data;
  if (job.status === "failed") return { state: "failed", message: job.error ?? "The scene could not be made. Your credits were returned." };
  const url = job.result?.["video_url"];
  const seconds = job.result?.["duration_seconds"];
  return job.status === "completed" && typeof url === "string"
    ? { state: "done", url, seconds: typeof seconds === "number" && seconds > 0 ? seconds : null }
    : { state: "working" };
}

const adoptResponse = z.object({ data: z.object({ id: z.string() }) });

export type AdoptResult = { readonly ok: true; readonly mediaId: string } | { readonly ok: false; readonly message: string; readonly code?: string };

/**
 * Copies a finished video into the user's own storage so the editor can read
 * and export it. Providers' links expire and are not meant for other sites.
 */
export async function adoptVideo(jobId: string): Promise<AdoptResult> {
  if (!z.string().uuid().safeParse(jobId).success) return { ok: false, message: "That video could not be found." };
  const result = await goApi(`/api/v1/library/${jobId}/adopt`, adoptResponse, { method: "POST", timeoutMs: 180_000 });
  return result.ok ? { ok: true, mediaId: result.data.data.id } : { ok: false, message: result.message, code: result.code };
}

const voiceSchema = z.object({ text: z.string().trim().min(1).max(MAX_VOICE_CHARS), voice: z.string().max(40).optional(), key: z.string().min(8).max(64), rest: restSchema.optional() });

/** Reads words aloud in one of the ready-made voices. Spends credits. */
export async function startVoice(input: z.input<typeof voiceSchema>): Promise<SceneStart> {
  const parsed = voiceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "That part has no words to say." };
  const { key, text, voice, rest } = parsed.data;
  const result = await goApi("/api/v1/voiceover", jobResponse, { method: "POST", headers: { "Idempotency-Key": key }, body: { text, ...(voice ? { voice } : {}), ...restBody(rest) } });
  return result.ok ? { ok: true, jobId: result.data.data.id } : { ok: false, message: result.message, code: result.code };
}

export type VoiceStatus = { readonly state: "working" } | { readonly state: "done" } | { readonly state: "failed"; readonly message: string } | { readonly state: "error"; readonly message: string };

export async function voiceStatus(jobId: string): Promise<VoiceStatus> {
  if (!z.string().uuid().safeParse(jobId).success) return { state: "failed", message: "That voice could not be found." };
  const result = await goApi(`/api/v1/jobs/${jobId}`, jobResponse);
  if (!result.ok) return { state: "error", message: result.message };
  const job = result.data.data;
  if (job.status === "failed") return { state: "failed", message: job.error ?? "The voice could not be made. Your credits were returned." };
  return job.status === "completed" ? { state: "done" } : { state: "working" };
}

const adoptedAudio = z.object({ data: z.object({ id: z.string().uuid() }) });

/** Copies a finished voice into the person's files so the editor can play it. */
export async function adoptVoice(jobId: string): Promise<{ readonly ok: true; readonly mediaId: string } | { readonly ok: false; readonly message: string }> {
  if (!z.string().uuid().safeParse(jobId).success) return { ok: false, message: "That voice could not be found." };
  const result = await goApi(`/api/v1/voiceover/${jobId}/adopt`, adoptedAudio, { method: "POST", timeoutMs: 60_000 });
  return result.ok ? { ok: true, mediaId: result.data.data.id } : { ok: false, message: result.message };
}

const talkingSchema = z.object({
  voiceJobId: z.string().uuid(),
  look: z.string().trim().min(1).max(300),
  aspectRatio: z.enum(["9:16", "16:9", "1:1"]).default("9:16"),
  prompt: z.string().trim().min(1).max(2000),
  key: z.string().min(8).max(64),
});

/** Lip-syncs a part's finished voice to the face of the video's look. Spends credits. */
export async function startTalkingScene(input: z.input<typeof talkingSchema>): Promise<SceneStart> {
  const parsed = talkingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "That talking part could not be started." };
  const { key, voiceJobId, look, aspectRatio, prompt } = parsed.data;
  const result = await goApi("/api/v1/editor/talking-scenes", jobResponse, {
    method: "POST",
    headers: { "Idempotency-Key": key },
    body: { voice_job_id: voiceJobId, look, aspect_ratio: aspectRatio, prompt },
  });
  return result.ok ? { ok: true, jobId: result.data.data.id } : { ok: false, message: result.message, code: result.code };
}

const longPlanResponse = z.object({
  data: z.array(z.object({ shows: z.string(), says: z.string(), talk: z.boolean(), cuts: z.array(z.object({ shows: z.string(), seconds: z.number().int() })).optional() })),
});

export type PlannedPart = z.infer<typeof longPlanResponse>["data"][number];

/** Asks for each part's pictures, words and whether it is said to the camera. Null means cut the script evenly instead. */
export async function planLong(input: { setting: string; story: string; seconds: readonly number[]; tour?: boolean; rooms?: readonly string[]; change?: string; person?: string; pictures?: readonly string[] }): Promise<readonly PlannedPart[] | null> {
  const tour = {
    ...(input.tour === true ? { tour: true } : {}),
    ...(input.rooms && input.rooms.length > 0 ? { rooms: input.rooms.map((room) => room.slice(0, 400)) } : {}),
    ...(input.change ? { change: input.change.slice(0, 300) } : {}),
    ...(input.person ? { person: input.person } : {}),
    ...(input.pictures ? { pictures: input.pictures } : {}),
  };
  const result = await goApi("/api/v1/editor/long-plan", longPlanResponse, { method: "POST", body: { setting: input.setting, story: input.story, seconds: input.seconds, ...tour }, timeoutMs: 60_000 });
  if (!result.ok || result.data.data.length !== input.seconds.length) return null;
  return result.data.data;
}

/** Has the rest of a video fitted to one edit made by hand. Null when it could not be done, and the edit stays as it was typed. */
export async function adjustLines(input: { readonly lines: readonly { readonly shows: string; readonly says: string; readonly seconds: number; readonly picture: string }[]; readonly line: number; readonly edited: string; readonly tour: boolean }): Promise<readonly PlannedPart[] | null> {
  const lines = input.lines.map((line) => ({ ...line, picture: line.picture.slice(0, 400) }));
  const result = await goApi("/api/v1/editor/lines/adjust", longPlanResponse, { method: "POST", body: { ...input, lines }, timeoutMs: 45_000 });
  return result.ok && result.data.data.length === lines.length ? result.data.data : null;
}

export type LongVideoResult = { readonly ok: true; readonly video: ServerLongVideo } | { readonly ok: false; readonly message: string; readonly code?: string };

const longVideoResponse = z.object({ data: serverLongVideoSchema });

/** Hands a long video to the server, which makes the rest of it even when the page is closed. */
export async function handOverLongVideo(projectId: string, generation: unknown): Promise<LongVideoResult> {
  const parsed = projectGenerationSchema.safeParse(generation);
  if (!z.string().uuid().safeParse(projectId).success || !parsed.success || !parsed.data.parts?.length) {
    return { ok: false, message: "This video could not be handed over. Reload the page." };
  }
  const result = await goApi("/api/v1/editor/long-videos", longVideoResponse, {
    method: "POST",
    headers: { "Idempotency-Key": parsed.data.jobId },
    body: handoverBody(projectId, parsed.data, () => crypto.randomUUID()),
  });
  return result.ok ? { ok: true, video: result.data.data } : { ok: false, message: result.message, code: result.code };
}

export async function longVideoStatus(id: string): Promise<LongVideoResult> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, message: "That video could not be found." };
  const result = await goApi(`/api/v1/editor/long-videos/${id}`, longVideoResponse);
  return result.ok ? { ok: true, video: result.data.data } : { ok: false, message: result.message, code: result.code };
}

const musicSchema = z.object({
  style: z.string().trim().min(1).max(400),
  seconds: z.number().int().min(10).max(360),
  key: z.string().min(8).max(64),
});

/** Starts two tracks of background music. Spends credits, so it only runs after the person presses the button. */
export async function startMusic(input: z.input<typeof musicSchema>): Promise<SceneStart> {
  const parsed = musicSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Describe the music in a few words." };
  const { key, style, seconds } = parsed.data;
  const result = await goApi("/api/v1/editor/music", jobResponse, { method: "POST", headers: { "Idempotency-Key": key }, body: { style, seconds } });
  return result.ok ? { ok: true, jobId: result.data.data.id } : { ok: false, message: result.message, code: result.code };
}

export async function musicStatus(jobId: string): Promise<VoiceStatus> {
  if (!z.string().uuid().safeParse(jobId).success) return { state: "failed", message: "That music could not be found." };
  const result = await goApi(`/api/v1/jobs/${jobId}`, jobResponse);
  if (!result.ok) return { state: "error", message: result.message };
  const job = result.data.data;
  if (job.status === "failed") return { state: "failed", message: job.error ?? "The music could not be made. Your credits were returned." };
  return job.status === "completed" ? { state: "done" } : { state: "working" };
}

/** Copies one finished track into the person's files. Keeping it twice gives the same file. */
export async function adoptMusicTrack(jobId: string, track: number): Promise<{ readonly ok: true; readonly mediaId: string } | { readonly ok: false; readonly message: string }> {
  if (!z.string().uuid().safeParse(jobId).success || !Number.isInteger(track) || track < 0 || track > 3) return { ok: false, message: "That music could not be found." };
  const result = await goApi(`/api/v1/editor/music/${jobId}/adopt?track=${track}`, adoptedAudio, { method: "POST", timeoutMs: 60_000 });
  return result.ok ? { ok: true, mediaId: result.data.data.id } : { ok: false, message: result.message };
}
