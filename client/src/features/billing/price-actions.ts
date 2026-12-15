"use server";

import { z } from "zod";

import { goApi } from "@/lib/go-api/client";

const pricesResponse = z.object({
  data: z.array(z.object({ action: z.string(), unit: z.string(), credits: z.number().int() })),
});

/** What each paid action costs this person, at their plan's rate, by action name. Null when it cannot be read. */
export async function readPrices(): Promise<Record<string, number> | null> {
  const result = await goApi("/api/v1/credits/prices", pricesResponse);
  if (!result.ok) return null;
  return Object.fromEntries(result.data.data.map((row) => [row.action, row.credits]));
}
