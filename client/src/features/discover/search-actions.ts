"use server";

import { z } from "zod";

import { isGoApiConfigured } from "@/lib/go-api/client";
import { logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import { SCRAPE_PLATFORMS } from "@/lib/social-scrape/types";

import { readDiscovery, startDiscovery } from "./go-discovery";
import { type DiscoverProgress, type DiscoverResult } from "./types";

/**
 * Searching a platform from the scroller.
 *
 * The search itself runs on the Go API, which calls Apify, keeps the user's
 * search history, and enforces per-user limits. These actions only check the
 * input and the session and pass the request on, so the Apify token and all
 * provider handling stay on the Go side. Starting answers at once; the browser
 * then waits for the result, however long the platform takes.
 *
 * Paging is still done client-side from the one set returned: a second Apify
 * run is a second charge and returns an overlapping page.
 */

const schema = z.object({
  query: z.string().trim().min(2, "Search for something a little longer").max(80),
  platform: z.enum(SCRAPE_PLATFORMS).default("tiktok"),
  country: z.string().regex(/^[A-Z]{2}$/u).optional(),
  industry: z.string().trim().max(60).optional(),
});

const searchId = z.string().uuid();

export async function searchSocial(input: z.input<typeof schema>): Promise<DiscoverResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Try another search" };
  }
  if (!(await signedIn())) return { status: "error", message: "Sign in to search." };
  if (!isGoApiConfigured()) return { status: "unconfigured" };

  const started = await startDiscovery(parsed.data);
  if (started.status === "failed") {
    logger.warn("discovery failed to start", { platform: parsed.data.platform, message: started.message });
    return { status: "error", message: started.message, code: started.code };
  }
  return { status: "started", id: started.id };
}

/** Reads a started search. The API only answers for the person who started it. */
export async function searchProgress(id: string): Promise<DiscoverProgress> {
  const parsed = searchId.safeParse(id);
  if (!parsed.success) return { status: "error", message: "That search could not be found." };
  if (!(await signedIn())) return { status: "error", message: "Sign in to search." };

  const state = await readDiscovery(parsed.data);
  if (state.status === "failed") {
    logger.warn("discovery failed", { message: state.message });
    return { status: "error", message: state.message };
  }
  return state;
}

async function signedIn(): Promise<boolean> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user !== null;
}
