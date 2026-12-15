"use server";

import { z } from "zod";

import { goApi, isGoApiConfigured } from "@/lib/go-api/client";

const ideaSchema = z.object({
  title: z.string(),
  idea: z.string(),
  why: z.string(),
  day: z.string(),
  format: z.string().optional(),
  seconds: z.number().int().nonnegative().optional(),
  platform: z.string().optional(),
});
const basisSchema = z.object({
  videos: z.number().int().nonnegative(),
  posts: z.number().int().nonnegative(),
  unlock: z.number().int().positive().default(3),
  locked: z.boolean().default(false),
});
const planSchema = z.object({ week: z.string(), ideas: z.array(ideaSchema), basis: basisSchema.default({ videos: 0, posts: 0, unlock: 3, locked: false }) });
export type WeekPlan = z.infer<typeof planSchema>;

const planResponse = z.object({ data: planSchema.nullable() });

/** This week's ideas, or null when none were written yet. */
export async function currentWeekPlan(): Promise<WeekPlan | null> {
  if (!isGoApiConfigured()) return null;
  const result = await goApi("/api/v1/week-plan", planResponse, { timeoutMs: 5_000 });
  return result.ok ? result.data.data : null;
}

export type PlanWeekResult = { readonly ok: true; readonly plan: WeekPlan } | { readonly ok: false; readonly message: string };

/** Has the AI write this week's ideas. Asking again in the same week is free. */
export async function planWeek(): Promise<PlanWeekResult> {
  if (!isGoApiConfigured()) return { ok: false, message: "Planning is not available right now." };
  const result = await goApi("/api/v1/week-plan", planResponse, { method: "POST", body: {}, timeoutMs: 60_000 });
  if (!result.ok) return { ok: false, message: result.message };
  return result.data.data ? { ok: true, plan: result.data.data } : { ok: false, message: "Your week could not be planned. Try again." };
}
