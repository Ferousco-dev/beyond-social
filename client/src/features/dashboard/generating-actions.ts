"use server";

import { z } from "zod";

import { goApi } from "@/lib/go-api/client";
import { generatingSchema, type Generating } from "@/lib/dashboard/generating";

const recentResponse = z.object({ data: z.array(generatingSchema).max(20) });

/** The person's long videos being made, and those finished in the last day. Null when the server could not say. */
export async function recentLongVideos(): Promise<readonly Generating[] | null> {
  const result = await goApi("/api/v1/editor/long-videos", recentResponse);
  return result.ok ? result.data.data : null;
}
