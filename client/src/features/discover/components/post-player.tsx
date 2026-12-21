"use client";

import { Play, RotateCw } from "@/components/icons";
import { useState, type ReactNode } from "react";

import { Spinner } from "@/components/ui/spinner";
import { isTikTokFile } from "@/lib/tiktok/url";

interface Props {
  readonly embedUrl: string | null;
  readonly title: string;
  readonly posterUrl: string | null;
  readonly videoUrl: string | null;
  readonly platformName: string;
  readonly postUrl: string;
}

/**
 * The platform's own player, started on demand.
 *
 * It used to load the moment a result was chosen, and the first result opens on
 * its own after every search, so each search loaded a player nobody had asked
 * for. TikTok answers that kind of traffic with a bare "overload-protect
 * triggered" page inside the frame, which cannot be detected from here. Showing
 * the picture first and loading the player on a press cuts those loads to the
 * ones someone wants, and a reload button covers the times it is still refused.
 */
export function PostPlayer({ embedUrl, title, posterUrl, videoUrl, platformName, postUrl }: Props): ReactNode {
  const [started, setStarted] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [videoFailed, setVideoFailed] = useState(false);

  if (videoUrl && !videoFailed && !(platformName === "TikTok" && isTikTokFile(videoUrl))) {
    return (
      <video
        src={videoUrl}
        poster={posterUrl ?? undefined}
        controls
        playsInline
        preload="metadata"
        onError={() => setVideoFailed(true)}
        aria-label={title}
        className="aspect-[9/16] w-full bg-black object-contain"
      />
    );
  }

  if (!embedUrl) {
    return (
      <div className="relative flex aspect-[9/16] w-full flex-col items-center justify-center gap-3 bg-canvas px-6 text-center">
        {posterUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- third-party poster used as a fallback
          <img src={posterUrl} alt="" referrerPolicy="no-referrer" className="absolute inset-0 size-full object-cover opacity-30" />
        ) : null}
        <p role="status" className="relative text-sm text-paper">
          This video could not play here.
        </p>
        <a href={postUrl} target="_blank" rel="noopener noreferrer" className="relative inline-flex min-h-10 items-center rounded-full bg-paper px-3 text-sm font-medium text-ink hover:bg-cloud">
          Open on {platformName}
        </a>
      </div>
    );
  }

  if (!started) {
    return <PosterButton posterUrl={posterUrl} title={title} onPlay={() => setStarted(true)} />;
  }

  return (
    <div className="relative">
      <iframe
        // Remounted on a reload, and on a different post.
        key={`${embedUrl}:${attempt}`}
        src={embedUrl}
        title={title}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        // The player is a third party: it gets no access to this document
        // and no ability to navigate the page it is embedded in.
        sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
        referrerPolicy="strict-origin-when-cross-origin"
        className="aspect-[9/16] w-full border-0"
      />
      <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-black px-3 py-2 text-xs text-white/70">
        <span>Player blank or showing an error?</span>
        <span className="flex gap-3">
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="inline-flex cursor-pointer items-center gap-1 underline underline-offset-2 hover:text-white">
            <RotateCw className="size-3" aria-hidden />
            Reload
          </button>
          <a href={postUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-white">
            Open on {platformName}
          </a>
        </span>
      </div>
    </div>
  );
}


/** A post's still picture with a play button, shown until the video is wanted. */
export function PosterButton({ posterUrl, title, onPlay, busy = false }: { posterUrl: string | null; title: string; onPlay: () => void; busy?: boolean }): ReactNode {
  return (
    <button
      type="button"
      onClick={onPlay}
      disabled={busy}
      aria-label={busy ? "Getting the video" : `Play ${title}`}
      className="group relative block aspect-[9/16] w-full cursor-pointer disabled:cursor-progress focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
    >
      {posterUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- a third party thumbnail shown as a still
        <img src={posterUrl} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />
      ) : null}
      <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/25 text-sm text-white transition-colors group-hover:bg-black/35">
        <span className="inline-flex size-14 items-center justify-center rounded-full bg-white/90 text-black">
          {busy ? <Spinner className="size-6" /> : <Play className="size-6 translate-x-0.5" aria-hidden />}
        </span>
        {busy ? "Getting the video" : null}
      </span>
    </button>
  );
}
