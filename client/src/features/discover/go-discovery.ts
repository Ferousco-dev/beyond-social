import "server-only";

import { goApi } from "@/lib/go-api/client";
import { isPassingReadFailure } from "@/lib/go-api/read-failure";
import { discoveryResponse, videosResponse, type GoVideo } from "@/lib/go-api/schemas";

import { type DiscoverPost } from "./types";

/**
 * Starting a discovery on the Go API and reading where it is.
 *
 * The API answers at once and does the scrape in the background, which can
 * take minutes when the platform is slow. Waiting happens in the browser (see
 * wait-for-discovery), so no server action is held open while Apify works.
 */

/** The API's own cap on videos per discovery. */
const DISCOVERY_LIMIT = 30;

export type DiscoveryFailure = { readonly status: "failed"; readonly message: string; readonly code?: string };

export type DiscoveryStart = { readonly status: "started"; readonly id: string } | DiscoveryFailure;

export type DiscoveryState =
  | { readonly status: "running" }
  | { readonly status: "ok"; readonly posts: readonly DiscoverPost[] }
  | DiscoveryFailure;

type Request =
  | { readonly platform: string; readonly query: string; readonly country?: string; readonly industry?: string }
  | { readonly url: string };

export async function startDiscovery(request: Request): Promise<DiscoveryStart> {
  const created = await goApi("/api/v1/discover", discoveryResponse, {
    method: "POST",
    body: "url" in request ? { url: request.url } : { ...request, limit: DISCOVERY_LIMIT },
  });
  if (!created.ok) return { status: "failed", message: created.message, code: created.code };
  return { status: "started", id: created.data.data.id };
}

export async function readDiscovery(id: string): Promise<DiscoveryState> {
  const current = await goApi(`/api/v1/discover/${encodeURIComponent(id)}`, discoveryResponse);
  if (!current.ok) return isPassingReadFailure(current.status) ? { status: "running" } : { status: "failed", message: current.message };
  const { status, error } = current.data.data;
  if (status === "failed") return { status: "failed", message: error ?? "The search failed." };
  if (status !== "completed") return { status: "running" };

  const videos = await goApi(`/api/v1/discover/${encodeURIComponent(id)}/videos?limit=${DISCOVERY_LIMIT}`, videosResponse);
  if (!videos.ok) return isPassingReadFailure(videos.status) ? { status: "running" } : { status: "failed", message: videos.message };
  return { status: "ok", posts: videos.data.data.map(toPost) };
}

function toPost(video: GoVideo): DiscoverPost {
  return {
    platform: video.platform,
    videoId: video.source_video_id,
    handle: video.creator_handle ?? "",
    url: video.url,
    playbackUrl: video.video_url ?? null,
    caption: video.caption ?? "",
    viewCount: video.view_count ?? null,
    thumbnailUrl: video.thumbnail_url ?? null,
    showsPerson: null,
    likeCount: video.like_count ?? null,
    commentCount: video.comment_count ?? null,
    shareCount: video.share_count ?? null,
    durationSeconds: video.duration_seconds ?? null,
    hashtags: video.hashtags,
    transcript: null,
    discoveryVideoId: video.id,
  };
}
