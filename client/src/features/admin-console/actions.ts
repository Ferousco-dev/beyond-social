"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { goApi } from "@/lib/go-api/client";
import { emptyResponse } from "@/lib/go-api/admin-schemas";

export type AdminResult = { readonly ok: true } | { readonly ok: false; readonly message: string };

const NAME = z.string().regex(/^[a-z_]{2,40}$/);

async function send(
  path: string,
  method: "PUT" | "POST" | "DELETE",
  body: unknown,
  refresh: string,
  headers?: Readonly<Record<string, string>>,
): Promise<AdminResult> {
  const result = await goApi(path, emptyResponse, { method, body, ...(headers ? { headers } : {}) });
  if (!result.ok) return { ok: false, message: result.message };
  revalidatePath(refresh);
  return { ok: true };
}

const invalid: AdminResult = { ok: false, message: "Check the values and try again." };

export async function saveProviderKey(name: string, value: string): Promise<AdminResult> {
  if (!NAME.safeParse(name).success || value.trim() === "") return invalid;
  return send(`/api/v1/admin/providers/${name}`, "PUT", { value: value.trim() }, "/dashboard/admin/providers");
}

export async function clearProviderKey(name: string): Promise<AdminResult> {
  if (!NAME.safeParse(name).success) return invalid;
  return send(`/api/v1/admin/providers/${name}`, "DELETE", undefined, "/dashboard/admin/providers");
}

export async function savePrice(action: string, credits: number, enabled: boolean): Promise<AdminResult> {
  if (!/^[a-z0-9_:]{2,60}$/.test(action) || !Number.isInteger(credits) || credits < 0) return invalid;
  return send(`/api/v1/admin/credits/prices/${action}`, "PUT", { credits, enabled }, "/dashboard/admin/pricing");
}

export async function saveSetting(key: string, value: number): Promise<AdminResult> {
  if (!NAME.safeParse(key).success || !Number.isInteger(value) || value < 0) return invalid;
  return send(`/api/v1/admin/credits/settings/${key}`, "PUT", { value }, "/dashboard/admin/pricing");
}

/** `key` is made once per change in the form, so a double click applies it once. */
export async function adjustUserCredits(userId: string, amount: number, reason: string, key: string): Promise<AdminResult> {
  if (!z.string().uuid().safeParse(userId).success || !z.string().uuid().safeParse(key).success || !Number.isInteger(amount) || amount === 0 || reason.trim() === "") {
    return { ok: false, message: "Enter a whole, non-zero amount and a reason." };
  }
  return send(`/api/v1/admin/users/${userId}/credits`, "POST", { amount, reason: reason.trim() }, `/dashboard/admin/users/${userId}`, { "Idempotency-Key": key });
}

export async function setUserSuspension(userId: string, suspended: boolean): Promise<AdminResult> {
  if (!z.string().uuid().safeParse(userId).success || typeof suspended !== "boolean") return invalid;
  return send(
    `/api/v1/admin/users/${userId}/suspension`,
    "PUT",
    { suspended },
    "/dashboard/admin/users",
  );
}

export async function resolveAlert(id: string): Promise<AdminResult> {
  if (!z.string().uuid().safeParse(id).success) return invalid;
  return send(`/api/v1/admin/alerts/${id}/resolve`, "POST", undefined, "/dashboard/admin/alerts");
}

const packSchema = z.object({
  name: z.string().trim().min(1).max(60),
  credits: z.number().int().min(1).max(1_000_000),
  priceCents: z.number().int().min(50).max(10_000_000),
  enabled: z.boolean(),
  sort: z.number().int().min(0).max(1000),
});

/** Creates a credit pack, or changes one when `id` is given. */
export async function saveCreditPack(id: string | null, input: z.input<typeof packSchema>): Promise<AdminResult> {
  const parsed = packSchema.safeParse(input);
  if (!parsed.success || (id !== null && !z.string().uuid().safeParse(id).success)) return invalid;
  const { priceCents, ...rest } = parsed.data;
  return send(id ? `/api/v1/admin/packs/${id}` : "/api/v1/admin/packs", id ? "PUT" : "POST", { ...rest, price_cents: priceCents, currency: "sgd" }, "/dashboard/admin/packs");
}

const paidPlanSchema = z.object({
  name: z.string().trim().min(1).max(40),
  creditsPerMonth: z.number().int().min(1).max(1_000_000),
  monthCents: z.number().int().min(50).max(10_000_000),
  yearCents: z.number().int().min(50).max(100_000_000),
  enabled: z.boolean(),
  sort: z.number().int().min(0).max(1000),
});

/** Changes a paid plan's name, credits or prices. New payments use them; earlier ones keep theirs. */
export async function savePaidPlan(id: string, input: z.input<typeof paidPlanSchema>): Promise<AdminResult> {
  const parsed = paidPlanSchema.safeParse(input);
  if (!parsed.success || !/^[a-z]{3,20}$/.test(id)) return invalid;
  const { creditsPerMonth, monthCents, yearCents, ...rest } = parsed.data;
  return send(
    `/api/v1/admin/plans/${id}`,
    "PUT",
    { ...rest, credits_per_month: creditsPerMonth, month_cents: monthCents, year_cents: yearCents, currency: "sgd" },
    "/dashboard/admin/packs",
  );
}

export async function deleteCreditPack(id: string): Promise<AdminResult> {
  if (!z.string().uuid().safeParse(id).success) return invalid;
  return send(`/api/v1/admin/packs/${id}`, "DELETE", undefined, "/dashboard/admin/packs");
}

const FROM = z.string().trim().min(3).max(120);

/** The name and address the product's emails come from. */
export async function saveEmailFrom(from: string): Promise<AdminResult> {
  if (!FROM.safeParse(from).success) return invalid;
  return send("/api/v1/admin/email", "PUT", { from: from.trim() }, "/dashboard/admin/providers");
}

const alertEmailResult = z.object({ data: z.object({ email: z.string(), test_sent: z.boolean().optional() }) });

/** Saves where provider alerts are emailed. An empty address stops them. A new address gets a sample alert. */
export async function saveAlertEmail(email: string): Promise<AdminResult & { readonly testSent?: boolean }> {
  const value = email.trim();
  if (value !== "" && !z.string().email().max(254).safeParse(value).success) return { ok: false, message: "Enter one email address, like you@example.com." };
  const result = await goApi("/api/v1/admin/alerts/email", alertEmailResult, { method: "PUT", body: { email: value } });
  if (!result.ok) return { ok: false, message: result.message };
  revalidatePath("/dashboard/admin/alerts");
  return { ok: true, testSent: result.data.data.test_sent === true };
}

export const VIDEO_ENGINES = ["", "kling-4.0", "seedance-2.5", "happywan", "auto"] as const;
export const AUTO_ENGINES = ["kling-3.0", "kling-4.0", "seedance-2.5", "happywan"] as const;
export type VideoEngine = (typeof VIDEO_ENGINES)[number];
export type AutoEngine = (typeof AUTO_ENGINES)[number];

export interface VideoSettings {
  readonly engine: VideoEngine;
  readonly autoEngines: readonly AutoEngine[];
  readonly heroPhotos: boolean;
  readonly lipSync: "" | "omnihuman-1-5" | "omnihuman-2-0";
  readonly voiceModel: "" | "v4";
}

export async function saveVideoSettings(settings: VideoSettings): Promise<AdminResult> {
  if (!VIDEO_ENGINES.includes(settings.engine) || !settings.autoEngines.every((engine) => AUTO_ENGINES.includes(engine))) return invalid;
  return send(
    "/api/v1/admin/video-settings",
    "PUT",
    { engine: settings.engine, auto_engines: settings.autoEngines, hero_photos: settings.heroPhotos, lip_sync: settings.lipSync, voice_model: settings.voiceModel },
    "/dashboard/admin/pricing",
  );
}
