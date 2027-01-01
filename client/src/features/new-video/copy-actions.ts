"use server";

import { z } from "zod";

import { goApi, isGoApiConfigured } from "@/lib/go-api/client";
import { isPassingReadFailure } from "@/lib/go-api/read-failure";
import { jobResponse } from "@/lib/go-api/schemas";

export type CopyStart =
  | { readonly status: "ok"; readonly jobId: string }
  | { readonly status: "error"; readonly message: string; /** Too many copies are being made; this one can wait its turn. */ readonly busy?: boolean };

export type CopyState =
  | { readonly status: "working"; readonly progress: number }
  | { readonly status: "ready"; readonly mediaId: string; readonly url: string }
  | { readonly status: "error"; readonly message: string };

/** A read of a copy that is still being made. "unread": the API was slow or asleep, so the wait tries again. */
export type CopyRead = CopyState | { readonly status: "unread" };

const startSchema = z.object({
  url: z.string().trim().url().max(2000),
  key: z.string().min(8).max(128),
});

const viewResponse = z.object({ data: z.object({ url: z.string().url() }) });

const COULD_NOT_PLAY = "This video could not be played here. Open it on the app instead.";

/**
 * Asks our server for its own copy of someone else's post, so it plays in our
 * player and can be trimmed. The same key on the same day returns the same copy.
 */
export async function startVideoCopy(input: z.input<typeof startSchema>): Promise<CopyStart> {
  const parsed = startSchema.safeParse(input);
  if (!parsed.success || !isGoApiConfigured()) return { status: "error", message: COULD_NOT_PLAY };
  const created = await goApi("/api/v1/analyses/previews", jobResponse, {
    method: "POST",
    body: { url: parsed.data.url },
    headers: { "Idempotency-Key": parsed.data.key },
  });
  if (!created.ok) return { status: "error", message: created.message, busy: created.code === "too_many_requests" };
  return { status: "ok", jobId: created.data.data.id };
}

/** Where a copy has got to, with a playable link once it is stored. */
export async function readVideoCopy(jobId: string): Promise<CopyRead> {
  if (!z.string().uuid().safeParse(jobId).success) return { status: "error", message: COULD_NOT_PLAY };
  const read = await goApi(`/api/v1/jobs/${jobId}`, jobResponse);
  if (!read.ok) return isPassingReadFailure(read.status) ? { status: "unread" } : { status: "error", message: read.message };
  const job = read.data.data;
  if (job.status === "failed") return { status: "error", message: job.error ?? COULD_NOT_PLAY };
  if (job.status !== "completed") return { status: "working", progress: job.progress };
  const mediaId = z.string().uuid().safeParse(job.result?.["media_id"]);
  if (!mediaId.success) return { status: "error", message: COULD_NOT_PLAY };
  const view = await goApi(`/api/v1/media/${mediaId.data}/url`, viewResponse);
  if (!view.ok) return isPassingReadFailure(view.status) ? { status: "unread" } : { status: "error", message: COULD_NOT_PLAY };
  return { status: "ready", mediaId: mediaId.data, url: view.data.data.url };
}

/** A playable link to the person's own stored copy of a reference video, or null when there is none. */
export async function referenceVideoUrl(mediaId: string): Promise<string | null> {
  if (!z.string().uuid().safeParse(mediaId).success || !isGoApiConfigured()) return null;
  const view = await goApi(`/api/v1/media/${mediaId}/url`, viewResponse);
  return view.ok ? view.data.data.url : null;
}
