"use client";

import { ExternalLink, Lightbulb } from "@/components/icons";

import { instagramEmbedUrl } from "@/lib/instagram/url";
import { tikTokEmbedUrl } from "@/lib/tiktok/url";
import { youTubeEmbedUrl } from "@/lib/youtube/url";
import { TransformPanel } from "@/features/transform/components/transform-panel";

import { PostPlayer } from "@/features/discover/components/post-player";
import { type DiscoverPost } from "@/features/discover/types";
import { PLATFORM_NAME, formatViews } from "@/features/discover/lib/platforms";

export function ReferencePreview({
  post,
  onUse,
  withTransform = false,
}: {
  post: DiscoverPost;
  onUse: (url: string) => void;
  withTransform?: boolean;
}) {
  const platformName = PLATFORM_NAME[post.platform];
  const embedUrl =
    post.platform === "instagram"
      ? instagramEmbedUrl(post.videoId)
      : post.platform === "youtube"
        ? youTubeEmbedUrl(post.videoId)
        : tikTokEmbedUrl(post.videoId);

  return (
    <div className="flex flex-col gap-3">
      <div className="mx-auto w-full max-w-[calc(45vh*9/16)] overflow-hidden rounded-lg border border-hairline bg-black lg:max-w-none">
        <PostPlayer
          key={post.videoId}
          embedUrl={embedUrl}
          title={`${platformName} post by @${post.handle}`}
          posterUrl={post.thumbnailUrl}
          videoUrl={post.playbackUrl}
          platformName={platformName}
          postUrl={post.url}
        />
      </div>
      <button
        type="button"
        onClick={() => onUse(post.url)}
        className="btn btn-primary btn-md"
      >
        <Lightbulb className="size-4" aria-hidden />
        Use this video
      </button>
      {post.viewCount !== null ? <p className="text-xs text-ink-soft">{formatViews(post.viewCount)} views</p> : null}
      <a href={post.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-ink-soft underline underline-offset-2 hover:text-ink">
        Open on {platformName}
        <ExternalLink className="size-3" aria-hidden />
      </a>
      {withTransform && post.discoveryVideoId && post.platform !== "youtube" ? (
        <TransformPanel key={post.discoveryVideoId} videoId={post.discoveryVideoId} />
      ) : null}
    </div>
  );
}