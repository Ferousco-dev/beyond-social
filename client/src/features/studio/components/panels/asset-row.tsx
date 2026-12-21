"use client";

import { Music2, Pause, Play, X } from "@/components/icons";
import { useState } from "react";

import { removeAsset } from "../../core/ops.ts";
import { type Asset } from "../../core/types.ts";
import { audition, stopAudition, usePlaying } from "../../hooks/use-audition";
import { ASSET_DRAG_TYPE, placeAsset } from "../../lib/place-asset";
import { resolveSrc } from "../../lib/media-ref";
import { useStudio } from "../../store/editor-store";
import { cn } from "@/lib/utils";

/**
 * One file in a panel. The round mark in front plays it, a tap on the row adds
 * it to the timeline, and it can also be dragged there.
 */
export function AssetRow({ asset }: { asset: Asset }) {
  const url = useStudio((s) => resolveSrc(asset.src, s.mediaUrls));
  const [media, setMedia] = useState<HTMLMediaElement | null>(null);
  const playing = usePlaying(media);
  const playable = asset.kind !== "image";

  return (
    <li
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData(ASSET_DRAG_TYPE, JSON.stringify(asset));
        event.dataTransfer.effectAllowed = "copy";
      }}
      className="group flex items-center gap-3 rounded-xl px-1.5 py-1.5 transition-colors hover:bg-ink/[0.05]"
    >
      <button
        type="button"
        disabled={!playable || !media}
        aria-label={playing ? `Stop ${asset.name}` : `Play ${asset.name}`}
        onClick={() => (playing ? stopAudition() : media && audition(media))}
        className="group/disc relative inline-flex size-9 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full bg-ink/[0.07] text-ink-soft transition-colors hover:bg-ink/15 hover:text-ink disabled:cursor-default"
      >
        {asset.kind === "image" && url ? (
          // eslint-disable-next-line @next/next/no-img-element -- a short-lived signed link, shown once as a thumbnail
          <img src={url} alt="" className="size-full object-cover" draggable={false} />
        ) : null}
        {asset.kind === "video" && url ? <video ref={setMedia} src={url} preload="metadata" playsInline className="size-full object-cover" /> : null}
        {asset.kind === "audio" && url ? <audio ref={setMedia} src={url} preload="none" /> : null}
        {playable ? (
          <span className={cn("absolute inset-0 items-center justify-center", playing ? "flex" : "hidden group-hover/disc:flex", asset.kind === "video" ? "bg-ink/50 text-canvas" : "bg-ink/15 text-ink")}>
            {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4 translate-x-px" aria-hidden />}
          </span>
        ) : null}
        {asset.kind === "audio" && !playing ? <Music2 className="size-4 group-hover/disc:hidden" aria-hidden /> : null}
      </button>
      <button
        type="button"
        onClick={() => placeAsset(asset)}
        title="Add to timeline"
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1 text-left"
      >
        <span className="truncate text-sm text-ink">{asset.name}</span>
        {asset.duration ? <span className="ml-auto shrink-0 text-xs tabular-nums text-ink-soft">{asset.duration.toFixed(1)}s</span> : null}
      </button>
      <button
        type="button"
        aria-label={`Remove ${asset.name} from this list`}
        onClick={() => useStudio.getState().edit((p) => removeAsset(p, asset.src))}
        className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-ink-soft opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:bg-ink/[0.07] hover:text-ink"
      >
        <X className="size-4" aria-hidden />
      </button>
    </li>
  );
}
