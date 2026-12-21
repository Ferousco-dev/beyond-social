"use client";

import { useRef, useState } from "react";

import { ExternalLink, Lightbulb } from "@/components/icons";
import { Chip } from "@/components/ui/choice-chips";

import { instagramEmbedUrl } from "@/lib/instagram/url";
import { tikTokEmbedUrl } from "@/lib/tiktok/url";
import { youTubeEmbedUrl } from "@/lib/youtube/url";
import { TransformPanel } from "@/features/transform/components/transform-panel";

import { PostPlayer, PosterButton } from "@/features/discover/components/post-player";
import { type DiscoverPost } from "@/features/discover/types";
import { PLATFORM_NAME, formatViews } from "@/features/discover/lib/platforms";

import { clock, fullPart, partChoice, type Part, type ReferenceChoice } from "../reference-choice";
import { canCopy, useVideoCopy, type VideoCopy } from "../use-video-copy";

import { Trimmer } from "./trimmer";

export function ReferencePreview({
  post,
  onUse,
  withTransform = false,
}: {
  post: DiscoverPost;
  onUse: (choice: ReferenceChoice) => void;
  withTransform?: boolean;
}) {
  const platformName = PLATFORM_NAME[post.platform];
  const { copy, fetchCopy, track } = useVideoCopy(post);
  const video = useRef<HTMLVideoElement>(null);
  const [setup, setSetup] = useState(false);
  const [duration, setDuration] = useState<number | null>(post.durationSeconds);
  const [part, setPart] = useState<Part | null>(null);
  const [length, setLength] = useState<"same" | "ai">(post.durationSeconds ? "same" : "ai");

  const own = canCopy(post) && copy.status !== "error";
  const range = part ?? fullPart(duration);
  const trimmable = setup && copy.status === "ready" && duration !== null && duration > 1;

  function begin(): void {
    setSetup(true);
    fetchCopy();
  }

  function trim(next: Part, moved: "start" | "end"): void {
    setPart(next);
    if (video.current) video.current.currentTime = moved === "start" ? next.start : next.end;
  }

  function stayInPart(): void {
    const player = video.current;
    if (!setup || !player || part === null) return;
    if (player.currentTime > part.end || player.currentTime < part.start - 0.5) player.currentTime = part.start;
  }

  return (
    <div ref={track} className="flex flex-col gap-3">
      <div className="mx-auto w-full max-w-[calc(45vh*9/16)] overflow-hidden rounded-lg border border-hairline bg-black lg:max-w-none">
        {own ? (
          <OwnPlayer
            copy={copy}
            title={`${platformName} post by @${post.handle}`}
            posterUrl={post.thumbnailUrl}
            onPlay={fetchCopy}
            videoRef={video}
            onDuration={(seconds) => setDuration((known) => (Number.isFinite(seconds) && seconds > 0 ? seconds : known))}
            onTime={stayInPart}
          />
        ) : (
          <PostPlayer
            key={post.videoId}
            embedUrl={embedUrlFor(post)}
            title={`${platformName} post by @${post.handle}`}
            posterUrl={post.thumbnailUrl}
            videoUrl={post.playbackUrl}
            platformName={platformName}
            postUrl={post.url}
          />
        )}
      </div>
      {copy.status === "error" ? <p className="text-xs text-ink-soft">{copy.message}</p> : null}

      {setup ? (
        <section aria-label="Use this video" className="flex flex-col gap-4 rounded-xl border border-hairline bg-paper p-4">
          {trimmable ? <Trimmer max={fullPart(duration).end} part={range} onChange={trim} /> : null}
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-ink">Length</p>
            <div className="flex flex-wrap gap-2">
              {duration !== null ? (
                <Chip selected={length === "same"} onClick={() => setLength("same")}>
                  Same as {part ? "this part" : "the video"} · {clock(range.end - range.start)}
                </Chip>
              ) : null}
              <Chip selected={length === "ai"} onClick={() => setLength("ai")}>
                Let AI pick
              </Chip>
            </div>
          </div>
          {canCopy(post) ? (
            <p className="text-xs text-ink-soft">We keep a copy for 24 hours to play and trim it, then delete it.</p>
          ) : null}
          <div className="flex gap-2">
            <button type="button" onClick={() => setSetup(false)} className="btn btn-secondary btn-md">
              Back
            </button>
            <button
              type="button"
              onClick={() => onUse(partChoice({ post, copy, duration, part, length }))}
              className="btn btn-primary btn-md flex-1"
            >
              Continue
            </button>
          </div>
        </section>
      ) : (
        <button type="button" onClick={begin} className="btn btn-primary btn-md">
          <Lightbulb className="size-4" aria-hidden />
          Use this video
        </button>
      )}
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

function embedUrlFor(post: DiscoverPost): string | null {
  if (post.platform === "instagram") return instagramEmbedUrl(post.videoId);
  if (post.platform === "youtube") return youTubeEmbedUrl(post.videoId);
  return tikTokEmbedUrl(post.videoId);
}

function OwnPlayer({
  copy,
  title,
  posterUrl,
  onPlay,
  videoRef,
  onDuration,
  onTime,
}: {
  copy: VideoCopy;
  title: string;
  posterUrl: string | null;
  onPlay: () => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  onDuration: (seconds: number) => void;
  onTime: () => void;
}) {
  if (copy.status === "ready") {
    return (
      <video
        ref={videoRef}
        src={copy.url}
        poster={posterUrl ?? undefined}
        controls
        autoPlay
        playsInline
        onLoadedMetadata={(event) => onDuration(event.currentTarget.duration)}
        onTimeUpdate={onTime}
        aria-label={title}
        className="aspect-[9/16] w-full bg-black object-contain"
      />
    );
  }
  return <PosterButton posterUrl={posterUrl} title={title} onPlay={onPlay} busy={copy.status === "working"} />;
}
