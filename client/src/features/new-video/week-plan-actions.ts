"use server";

import { headers } from "next/headers";
import { z } from "zod";

import { goApi, isGoApiConfigured } from "@/lib/go-api/client";

const exampleSchema = z.object({
  platform: z.enum(["tiktok", "instagram", "youtube"]),
  video_id: z.string(),
  url: z.string().url().startsWith("https://"),
  cover: z.string().optional(),
  handle: z.string().optional(),
  views: z.number().int().nonnegative(),
});
export type WeekExample = z.infer<typeof exampleSchema>;

const ideaSchema = z.object({
  title: z.string(),
  idea: z.string(),
  why: z.string(),
  day: z.string(),
  format: z.string().optional(),
  seconds: z.number().int().nonnegative().optional(),
  platform: z.string().optional(),
  example: exampleSchema.optional().catch(undefined),
});
const basisSchema = z.object({
  videos: z.number().int().nonnegative(),
  posts: z.number().int().nonnegative(),
});
const planSchema = z.object({ week: z.string(), industry: z.string().default(""), ideas: z.array(ideaSchema), basis: basisSchema.default({ videos: 0, posts: 0 }) });
export type WeekPlan = z.infer<typeof planSchema>;

const planResponse = z.object({ data: planSchema.nullable() });

/** This week's ideas, or null when none were written yet. */
export async function currentWeekPlan(): Promise<WeekPlan | null> {
  if (!isGoApiConfigured()) return null;
  const result = await goApi("/api/v1/week-plan", planResponse, { timeoutMs: 5_000 });
  return result.ok ? result.data.data : null;
}

export type PlanWeekResult = { readonly ok: true; readonly plan: WeekPlan } | { readonly ok: false; readonly message: string };

/** Where the visitor is, as the host works it out. Empty on a laptop. */
async function whereTheyAre(): Promise<{ country: string }> {
  return { country: (await headers()).get("x-vercel-ip-country") ?? "" };
}

/** Starts looking for the best videos in the person's industry, and says whether they are in. Null when it could not be asked. */
export async function prepareWeek(): Promise<boolean | null> {
  if (!isGoApiConfigured()) return true;
  const result = await goApi("/api/v1/week-plan/examples", z.object({ data: z.object({ ready: z.boolean() }) }), { method: "POST", body: await whereTheyAre(), timeoutMs: 15_000 });
  return result.ok ? result.data.data.ready : null;
}

/** Has the AI write this week's ideas. Asking again in the same week is free. */
export async function planWeek(): Promise<PlanWeekResult> {
  if (!isGoApiConfigured()) return { ok: false, message: "Planning is not available right now." };
  const result = await goApi("/api/v1/week-plan", planResponse, { method: "POST", body: await whereTheyAre(), timeoutMs: 60_000 });
  if (!result.ok) return { ok: false, message: result.message };
  return result.data.data ? { ok: true, plan: result.data.data } : { ok: false, message: "Your week could not be planned. Try again." };
}
