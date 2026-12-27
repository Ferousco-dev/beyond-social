"use server";

import { z } from "zod";

import { goApi, isGoApiConfigured } from "@/lib/go-api/client";
import { uploadSlotResponse } from "@/lib/go-api/schemas";

type Failure = { readonly status: "error"; readonly message: string };

const secretSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const idSchema = z.string().uuid();
const labelSchema = z.string().trim().min(1, "Give it a label").max(60, "Labels run up to 60 characters");

const offline: Failure = { status: "error", message: "Phone recording is not available right now." };
const gone: Failure = { status: "error", message: "This code has expired or was already used. Make a new one on your computer." };

const linkResponse = z.object({ data: z.object({ id: z.string().uuid(), secret: z.string(), expires_at: z.string() }) });
const stateResponse = z.object({
  data: z.object({ state: z.enum(["waiting", "saving", "done", "expired"]), expires_at: z.string(), asset_id: z.string().optional() }),
});
const openResponse = z.object({ data: z.object({ label: z.string(), expires_at: z.string(), long_voice: z.boolean().optional() }) });
const finishResponse = z.object({ data: z.object({ label: z.string() }) });

export type PhoneLink = { readonly status: "ok"; readonly id: string; readonly secret: string; readonly expiresAt: string } | Failure;
export type PhoneLinkState = { readonly status: "ok"; readonly state: "waiting" | "saving" | "done" | "expired" } | Failure;

/** A ten-minute, single-use link for recording this voice on a phone. */
export async function makePhoneLink(label: string): Promise<PhoneLink> {
  const parsed = labelSchema.safeParse(label);
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Give it a label" };
  if (!isGoApiConfigured()) return offline;
  const result = await goApi("/api/v1/voice-links", linkResponse, { method: "POST", body: { label: parsed.data } });
  if (!result.ok) return { status: "error", message: result.message };
  const { id, secret, expires_at } = result.data.data;
  return { status: "ok", id, secret, expiresAt: expires_at };
}

export async function phoneLinkState(id: string): Promise<PhoneLinkState> {
  if (!idSchema.safeParse(id).success) return gone;
  if (!isGoApiConfigured()) return offline;
  const result = await goApi(`/api/v1/voice-links/${id}`, stateResponse);
  return result.ok ? { status: "ok", state: result.data.data.state } : { status: "error", message: result.message };
}

export type PhoneOpen = { readonly status: "ok"; readonly label: string; readonly expiresAt: string; readonly longVoice: boolean } | Failure;

/** What the phone shows: the voice's label. Nothing about whose account it is. */
export async function openPhoneLink(secret: string): Promise<PhoneOpen> {
  if (!secretSchema.safeParse(secret).success) return gone;
  if (!isGoApiConfigured()) return offline;
  const result = await goApi("/api/v1/voice-capture/open", openResponse, { method: "POST", anonymous: true, body: { secret } });
  if (!result.ok) return result.status === 410 ? gone : { status: "error", message: result.message };
  return { status: "ok", label: result.data.data.label, expiresAt: result.data.data.expires_at, longVoice: result.data.data.long_voice === true };
}

export type PhoneSlot = { readonly status: "ok"; readonly id: string; readonly path: string; readonly token: string } | Failure;

export async function phoneUploadSlot(secret: string, size: number): Promise<PhoneSlot> {
  if (!secretSchema.safeParse(secret).success || !Number.isInteger(size) || size <= 0) return gone;
  if (!isGoApiConfigured()) return offline;
  const result = await goApi("/api/v1/voice-capture/upload", uploadSlotResponse, { method: "POST", anonymous: true, body: { secret, size_bytes: size } });
  if (!result.ok) return result.status === 410 ? gone : { status: "error", message: result.message };
  return { status: "ok", ...result.data.data };
}

export async function finishPhoneRecording(secret: string, mediaId: string): Promise<{ readonly status: "ok"; readonly label: string } | Failure> {
  if (!secretSchema.safeParse(secret).success || !idSchema.safeParse(mediaId).success) return gone;
  if (!isGoApiConfigured()) return offline;
  const result = await goApi("/api/v1/voice-capture/finish", finishResponse, { method: "POST", anonymous: true, body: { secret, media_id: mediaId } });
  if (!result.ok) return result.status === 410 ? gone : { status: "error", message: result.message };
  return { status: "ok", label: result.data.data.label };
}
