"use server";

import { z } from "zod";

import { logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import { isGoApiConfigured } from "@/lib/go-api/client";
import { parseShortLink, parseSocialUrl } from "@/lib/social-scrape/url";

import { startDiscovery } from "./go-discovery";

/**
 * Looking up the one post someone pastes a link to, rather than searching for
 * it. Runs through the Go API like a search, so the post is stored and can be
 * transformed, and is waited for the same way (searchProgress).
 */

const schema = z.object({ url: z.string().trim().url().max(2000) });

export type ScrapeUrlResult =
  | { status: "started"; id: string }
  /** Not a TikTok or Instagram post link, short or full. */
  | { status: "unrecognised" }
  | { status: "unconfigured" }
  | { status: "error"; message: string };

export async function scrapePostFromUrl(input: z.input<typeof schema>): Promise<ScrapeUrlResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { status: "error", message: "That does not look like a link." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: "error", message: "Sign in to use a link." };

  const target = parseSocialUrl(parsed.data.url) ?? parseShortLink(parsed.data.url);
  if (!target) return { status: "unrecognised" };

  if (!isGoApiConfigured()) return { status: "unconfigured" };

  const started = await startDiscovery({ url: target.url });
  if (started.status === "failed") {
    logger.warn("post url discovery failed", { platform: target.platform, message: started.message });
    return { status: "error", message: "Could not reach that post just now." };
  }
  return { status: "started", id: started.id };
}
