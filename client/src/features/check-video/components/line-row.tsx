"use client";

import { useId, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";

import { ChevronDown, PenSquare, Play, X } from "@/components/icons";
import { Spinner } from "@/components/ui/spinner";
import { type LibraryAsset } from "@/features/asset-library/types";
import { MAX_SAYS_CHARS, shotOf } from "@/features/generate-form/review-plan";
import { inCharacters } from "@/features/generate-form/words-in";
import { type SentScene } from "@/features/generate-form/sent-scene";
import { type Shape } from "@/features/new-video/components/shape-pick";
import { PickedMedia } from "@/features/new-video/components/picked-media";
import { cn } from "@/lib/utils";

import { tooLong, type CheckLine } from "../lines";
import { type Ways } from "../ways";
import { ReferencePiece } from "./reference-piece";
import { SentPanel } from "./sent-panel";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

const FRAMES: Readonly<Record<Shape, string>> = { "9:16": "h-24 w-[54px]", "16:9": "h-[54px] w-24", "1:1": "size-[72px]" };
/** A phone-shaped piece, as tall as the photo beside it. */
const PIECES: Readonly<Record<Shape, string>> = { "9:16": "h-24 w-[54px]", "16:9": "h-[54px] w-[30px]", "1:1": "h-[72px] w-10" };
const MAX_SHOT = 400;
const FIELD = "mt-0.5 block w-full resize-none bg-transparent field-sizing-content placeholder:text-ink-soft focus:outline-none focus-visible:outline-none";
/** A box that looks like it can be typed in, because it can. */
const BOX = "group/box block cursor-text rounded-2xl border border-hairline bg-paper px-3.5 py-2.5 transition-colors hover:border-ink-soft focus-within:border-primary focus-within:ring-1 focus-within:ring-primary";
const NAME = "flex items-center justify-between text-xs font-medium text-ink-soft";

/** One line of the video: its picture in the video's shape, the words said, and what happens on screen. */
export function LineRow({
  line,
  number,
  asset,
  person,
  sent,
  assets,
  shape,
  copied,
  disabled,
  locked,
  adjusting,
  onSays,
  onShows,
  onWay, likeVideo,
  onEveryLine,
  onDone,
  onSwap,
  onRemove,
}: {
  line: CheckLine;
  number: number;
  asset: LibraryAsset | undefined;
  /** Who is filmed inside the place in this picture. */
  person: LibraryAsset | undefined;
  /** What this line asks the video model for. Null when it plays the person's own video. */
  sent: SentScene | null;
  assets: readonly LibraryAsset[];
  shape: Shape;
  /** The reference video to show beside the photo, once it can play. */
  copied: string | null;
  disabled: boolean;
  /** Nothing can be typed or picked. While the rest is fitted to an edit, everything but removing a line still can. */
  locked: boolean;
  /** The video is being fitted to an edit made here. */
  adjusting: boolean;
  onSays: (says: string) => void;
  /** Null when the line is the person's own video, which plays as it was filmed. */
  onShows: ((shows: string) => void) | null;
  onWay: (way: Ways) => void;
  /** The reference video is filmed a way of its own here, which this line follows until another is picked. */
  likeVideo: boolean;
  /** Null when no other line shows the same kind of thing. */
  onEveryLine: (() => void) | null;
  /** Typing on this line has finished. Going from its words to its shot is still typing. */
  onDone: () => void;
  /** Null when the picture is the person's own video, which plays whole. */
  onSwap: (() => void) | null;
  onRemove: (() => void) | null;
}): ReactNode {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const typing = {
    onBlur: (event: FocusEvent<HTMLTextAreaElement>): void => {
      const next = event.relatedTarget;
      const row = event.currentTarget.closest("li");
      if (document.activeElement === event.currentTarget || (next instanceof HTMLTextAreaElement && next.dataset["script"] !== undefined && row?.contains(next))) return;
      onDone();
    },
    onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>): void => {
      if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
      event.preventDefault();
      event.currentTarget.blur();
    },
  };
  const most = tooLong(line);
  const place = asset?.label ?? "Photo";
  const name = person ? `${place}, with ${person.label} in it` : place;
  const photo =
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
  const picture = (
    <>
      {photo}
      {person ? (
        <span className="absolute bottom-1 right-1 size-6 overflow-hidden rounded-full ring-2 ring-canvas">
          <PickedMedia asset={person} />
        </span>
      ) : null}
    </>
  );
  const frame = cn("relative block shrink-0 overflow-hidden rounded-xl bg-ink/10", FRAMES[shape]);

  return (
    <li className="group/line p-4">
      <div className="flex gap-4">
      <div className="flex shrink-0 items-start gap-1.5">
        {copied !== null && line.copyFrom !== undefined ? <ReferencePiece src={copied} from={line.copyFrom} seconds={line.seconds} number={number} className={PIECES[shape]} /> : null}
      {onSwap ? (
        <button type="button" onClick={onSwap} disabled={locked} aria-label={`Change the picture on line ${number}: ${name}`} title={name} className={cn(frame, "cursor-pointer transition-opacity hover:opacity-85 disabled:cursor-default", FOCUS)}>
          {picture}
        </button>
      ) : (
        <span className={frame} title={name}>
          {picture}
        </span>
      )}
      </div>
      <div className="min-w-0 flex-1">
        <label className={BOX}>
        <span className={NAME}>
          They say
          <PenSquare className="size-3.5" aria-hidden />
        </span>
        <textarea
          data-script=""
          value={line.says}
          onChange={(event) => onSays(event.target.value)}
          {...typing}
          disabled={locked}
          rows={1}
          maxLength={MAX_SAYS_CHARS}
          aria-label={`Words on line ${number}`}
          aria-invalid={most !== null}
          placeholder="No words"
          className={cn(FIELD, "text-base font-medium leading-6 text-ink")}
        />
        </label>
        {most !== null ? (
          <p role="alert" className="mt-1 text-sm text-destructive">
            Too long for {line.seconds} seconds. Keep it to {inCharacters(line.says) ? `${most * 2} characters` : `${most} words`}.
          </p>
        ) : null}
        {onShows ? (
          <label className={cn(BOX, "mt-2")}>
            <span className={NAME}>
              What happens
              <PenSquare className="size-3.5" aria-hidden />
            </span>
            <textarea data-script="" value={line.shows} onChange={(event) => onShows(event.target.value.replace(/\n/gu, " "))} {...typing} disabled={locked} rows={1} maxLength={MAX_SHOT} aria-label={`What happens on line ${number}`} placeholder="A slow camera move." className={cn(FIELD, "text-sm leading-5 text-ink")} />
          </label>
        ) : null}
        {sent ? (
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={panel} className={cn("mt-2 inline-flex h-8 cursor-pointer items-center gap-1 rounded-full text-sm font-medium text-ink-soft transition-colors hover:text-ink", FOCUS)}>
            Camera and AI instructions
            <ChevronDown className={cn("size-4 transition-transform motion-reduce:transition-none", open && "rotate-180")} aria-hidden />
          </button>
        ) : null}
      </div>
      <div className="flex w-8 shrink-0 flex-col items-center gap-1">
        {adjusting ? (
          <span role="status" aria-label={`Adjusting the video to line ${number}`} className="grid h-6 place-items-center">
            <Spinner className="size-4 text-primary" />
          </span>
        ) : (
          <span className="text-sm leading-6 tabular-nums text-ink-soft">{line.seconds}s</span>
        )}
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
      </div>
      {sent && open ? <SentPanel id={panel} scene={sent} assets={assets} own={[shotOf(line), line.says, line.camera ?? "", line.manner ?? ""]} ways={line} likeVideo={likeVideo} disabled={locked} onWay={onWay} onEveryLine={onEveryLine} number={number} /> : null}
    </li>
  );
}
