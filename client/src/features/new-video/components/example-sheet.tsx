"use client";

import { type ReactNode } from "react";

import { PostPlayer } from "@/features/discover/components/post-player";
import { PLATFORM_NAME } from "@/features/discover/lib/platforms";
import { instagramEmbedUrl } from "@/lib/instagram/url";
import { tikTokEmbedUrl } from "@/lib/tiktok/url";
import { youTubeEmbedUrl } from "@/lib/youtube/url";

import { type WeekExample } from "../week-plan-actions";
import { OptionSheet } from "./option-sheet";

const EMBED = { tiktok: tikTokEmbedUrl, instagram: instagramEmbedUrl, youtube: youTubeEmbedUrl } as const;

/** The real video an idea follows, playing, with the button to make the person's own. */
export function ExampleSheet({ title, why, example, onUse, onClose, onClosed }: { title: string; why: string; example: WeekExample; onUse: () => void; onClose: () => void; onClosed?: (() => void) | undefined }): ReactNode {
  return (
    <OptionSheet open title={title} description={why} onClose={onClose} {...(onClosed ? { onClosed } : {})}>
      <div className="mx-auto w-full max-w-[min(300px,calc(58dvh*9/16))] overflow-hidden rounded-2xl bg-black">
        <PostPlayer embedUrl={EMBED[example.platform](example.video_id)} title={`Example by @${example.handle ?? ""}`} posterUrl={example.cover ?? null} videoUrl={null} platformName={PLATFORM_NAME[example.platform]} postUrl={example.url} />
      </div>
      <button type="button" onClick={onUse} className="btn btn-primary btn-md mx-auto mt-4 flex w-full max-w-[300px]">
        Make this
      </button>
    </OptionSheet>
  );
}
