"use client";

import { type ReactNode } from "react";

import { Play, Video, X } from "@/components/icons";
import { type LibraryAsset } from "@/features/asset-library/types";
import { MAX_SAYS_CHARS } from "@/features/generate-form/review-plan";
import { type Shape } from "@/features/new-video/components/shape-pick";
import { PickedMedia } from "@/features/new-video/components/picked-media";
import { cn } from "@/lib/utils";

import { tooLong, type CheckLine } from "../lines";
import { ReferencePiece } from "./reference-piece";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

const FRAMES: Readonly<Record<Shape, string>> = { "9:16": "h-24 w-[54px]", "16:9": "h-[54px] w-24", "1:1": "size-[72px]" };
/** A phone-shaped piece, as tall as the photo beside it. */
const PIECES: Readonly<Record<Shape, string>> = { "9:16": "h-24 w-[54px]", "16:9": "h-[54px] w-[30px]", "1:1": "h-[72px] w-10" };
const MAX_SHOT = 240;
const FIELD = "block w-full resize-none bg-transparent field-sizing-content placeholder:text-ink-soft focus:outline-none focus-visible:outline-none";

/** One line of the video: its picture in the video's shape, the words said, and what happens on screen. */
export function LineRow({
  line,
  number,
  asset,
  shape,
  copied,
  disabled,
  onSays,
  onShows,
  onSwap,
  onRemove,
}: {
  line: CheckLine;
  number: number;
  asset: LibraryAsset | undefined;
  shape: Shape;
  /** The reference video to show beside the photo, once it can play. */
  copied: string | null;
  disabled: boolean;
  onSays: (says: string) => void;
  /** Null when the line is the person's own video, which plays as it was filmed. */
  onShows: ((shows: string) => void) | null;
  /** Null when the picture is the person's own video, which plays whole. */
  onSwap: (() => void) | null;
  onRemove: (() => void) | null;
}): ReactNode {
  const most = tooLong(line);
  const name = asset?.label ?? "Photo";
  const picture =
    asset?.file_kind === "video" && asset.url ? (
      <>
        <video src={`${asset.url}#t=${line.trimIn ?? 0}`} muted playsInline preload="metadata" className="size-full object-cover" />
        <span className="absolute bottom-1 left-1 grid size-5 place-items-center rounded-full bg-black/70 text-white">
          <Play className="size-2.5" aria-hidden />
        </span>
      </>
    ) : asset ? (
      <PickedMedia asset={asset} />
    ) : null;
  const frame = cn("relative block shrink-0 overflow-hidden rounded-xl bg-ink/10", FRAMES[shape]);

  return (
    <li className="group/line flex gap-4 p-4">
      <div className="flex shrink-0 items-start gap-1.5">
        {copied !== null && line.copyFrom !== undefined ? <ReferencePiece src={copied} from={line.copyFrom} seconds={line.seconds} number={number} className={PIECES[shape]} /> : null}
      {onSwap ? (
        <button type="button" onClick={onSwap} disabled={disabled} aria-label={`Change the picture on line ${number}: ${name}`} title={name} className={cn(frame, "cursor-pointer transition-opacity hover:opacity-85 disabled:cursor-default", FOCUS)}>
          {picture}
        </button>
      ) : (
        <span className={frame} title={name}>
          {picture}
        </span>
      )}
      </div>
      <div className="min-w-0 flex-1">
        <textarea
          value={line.says}
          onChange={(event) => onSays(event.target.value)}
          disabled={disabled}
          rows={1}
          maxLength={MAX_SAYS_CHARS}
          aria-label={`Words on line ${number}`}
          aria-invalid={most !== null}
          placeholder="No words"
          className={cn(FIELD, "text-base font-medium leading-6 text-ink")}
        />
        {most !== null ? (
          <p role="alert" className="mt-1 text-sm text-destructive">
            Too long for {line.seconds} seconds. Keep it to {most} words.
          </p>
        ) : null}
        {onShows ? (
          <div className="mt-2 flex gap-2 text-ink-soft">
            <Video className="mt-0.5 size-4 shrink-0" aria-hidden />
            <textarea value={line.shows} onChange={(event) => onShows(event.target.value.replace(/\n/gu, " "))} disabled={disabled} rows={1} maxLength={MAX_SHOT} aria-label={`What happens on line ${number}`} placeholder="A slow camera move." className={cn(FIELD, "text-sm leading-5 text-ink-soft focus:text-ink")} />
          </div>
        ) : null}
      </div>
      <div className="flex w-8 shrink-0 flex-col items-center gap-1">
        <span className="text-sm leading-6 tabular-nums text-ink-soft">{line.seconds}s</span>
        {onRemove ? (
          <button
            type="button"
            onClick={onRemove}
            disabled={disabled}
            aria-label={`Remove line ${number}`}
            className="grid size-8 cursor-pointer place-items-center rounded-full text-ink-soft opacity-0 transition-opacity hover:bg-cloud hover:text-ink focus-visible:bg-cloud focus-visible:text-ink focus-visible:opacity-100 focus-visible:outline-none group-hover/line:opacity-100 disabled:cursor-default [@media(hover:none)]:opacity-100"
          >
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
      </div>
    </li>
  );
}
