"use client";

import { type CSSProperties, type ReactNode } from "react";

import { PlatformLogo } from "@/components/brand/platform-logo";
import { Play, Plus, X } from "@/components/icons";
import { Spinner } from "@/components/ui/spinner";
import { type LibraryAsset } from "@/features/asset-library/types";
import { cn } from "@/lib/utils";

import { type ShownReference } from "../use-reference";
import { PickedMedia } from "./picked-media";
import { PlayVoice } from "./play-voice";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
const REMOVE = cn(
  "absolute z-10 grid size-5 cursor-pointer place-items-center rounded-full bg-black/75 text-white opacity-0 shadow-sm transition-opacity focus-visible:opacity-100 [@media(hover:none)]:opacity-100 [&_svg]:size-3",
  FOCUS,
);
/** Past this many, the rest are counted on the last print. */
const SHOWN = 5;
/** A small lean each way, so the photos sit like prints on a table. */
const LEANS = ["-5deg", "3deg", "-2deg", "5deg"] as const;

/** The same row while the saved files are on their way, so the box never looks empty when it is not. */
export function PickedWaiting(): ReactNode {
  return (
    <div role="status" aria-label="Getting your assets" className="flex animate-pulse items-center gap-6 px-5 pt-5 motion-reduce:animate-none">
      <span className="h-16 w-36 rounded-full bg-ink/10" />
      <span className="flex pl-1">
        {LEANS.slice(0, 3).map((lean) => (
          <span key={lean} style={{ rotate: lean }} className="-ml-3 h-[72px] w-14 rounded-xl border-[3px] border-cloud bg-ink/10 first:ml-0" />
        ))}
      </span>
    </div>
  );
}

/** What is in the video so far: who is in it and how they sound, their photos, and any reference. */
export function PickedStrip({
  picked,
  title,
  reference,
  onOpen,
  onPerson,
  onVoice,
  onOpenReference,
  onRemove,
  onRemoveReference,
}: {
  picked: readonly LibraryAsset[];
  /** The assets the photos come from. */
  title: string;
  reference: ShownReference | null;
  onOpen: () => void;
  /** Opens the choice of who is in it. */
  onPerson: () => void;
  /** Opens the choice of their voice. */
  onVoice: () => void;
  onOpenReference: () => void;
  onRemove: (item: LibraryAsset) => void;
  onRemoveReference: () => void;
}): ReactNode {
  const face = picked.find((item) => item.kind === "face");
  const voice = picked.find((item) => item.kind === "voice");
  const places = picked.filter((item) => item !== face && item !== voice);
  const shown = places.length > SHOWN ? places.slice(0, SHOWN - 1) : places;
  const more = places.length - shown.length;

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4 px-5 pt-5 pr-24">
      <div className="flex h-16 items-center rounded-full bg-paper p-1.5">
        {face ? (
          <span className="group/face relative">
            <button type="button" onClick={onPerson} aria-label={face.label} title={face.label} className={cn("relative block size-[52px] cursor-pointer overflow-hidden rounded-full", FOCUS)}>
              <PickedMedia asset={face} />
            </button>
            <button type="button" onClick={() => onRemove(face)} aria-label={`Remove ${face.label}`} className={cn(REMOVE, "-left-1 -top-1 group-hover/face:opacity-100")}>
              <X aria-hidden />
            </button>
          </span>
        ) : (
          <button type="button" onClick={onPerson} className={cn("flex h-[52px] cursor-pointer items-center gap-2.5 rounded-full pr-4 text-sm font-semibold text-ink", FOCUS)}>
            <span aria-hidden className="grid size-[52px] place-items-center rounded-full bg-primary text-primary-foreground">
              <Plus className="size-5" />
            </span>
            Pick a person
          </button>
        )}
        {voice ? (
          <span className="group/voice relative">
            <PlayVoice asset={voice} />
            <button type="button" onClick={() => onRemove(voice)} aria-label="Remove the voice" className={cn(REMOVE, "-right-1.5 -top-2 group-hover/voice:opacity-100")}>
              <X aria-hidden />
            </button>
          </span>
        ) : face ? (
          <button type="button" onClick={onVoice} className={cn("ml-1 flex h-[52px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-ink", FOCUS)}>
            <Plus className="size-4" aria-hidden />
            Add voice
          </button>
        ) : null}
      </div>

      {places.length > 0 ? (
        <div className="flex items-center gap-4">
          <ul aria-label={`Photos and videos of ${title}`} className="flex pl-1">
            {shown.map((place, index) => (
              <li
                key={place.id}
                style={{ "--lean": LEANS[index % LEANS.length] } as CSSProperties}
                className="group/print relative -ml-3 rotate-(--lean) transition-[transform,margin] duration-300 ease-[cubic-bezier(0.2,1.3,0.4,1)] first:ml-0 hover:z-10 hover:mx-3 hover:-translate-y-2 hover:rotate-0 hover:scale-125 focus-within:z-10 focus-within:rotate-0 motion-reduce:transition-none"
              >
                <button type="button" onClick={onOpen} aria-label={place.label} className={cn("relative block h-[72px] w-14 cursor-pointer overflow-hidden rounded-xl border-[3px] border-white bg-paper shadow-[0_4px_14px_rgb(0_0_0/0.28)]", FOCUS)}>
                  <PickedMedia asset={place} />
                  <span aria-hidden className="absolute bottom-1 left-1 flex h-[18px] min-w-[18px] items-center justify-center gap-0.5 rounded-full bg-black/70 px-1 text-[10px] font-semibold leading-none text-white">
                    {index + 1}
                    {place.file_kind === "video" ? <Play className="size-2" /> : null}
                  </span>
                </button>
                <button type="button" onClick={() => onRemove(place)} aria-label={`Remove ${place.label}`} className={cn(REMOVE, "-right-1.5 -top-1.5 group-hover/print:opacity-100")}>
                  <X aria-hidden />
                </button>
                <span aria-hidden className="pointer-events-none absolute left-1/2 top-full mt-1.5 max-w-32 -translate-x-1/2 truncate rounded-full bg-black/85 px-2 py-1 text-[10px] font-medium leading-none text-white opacity-0 transition-opacity group-hover/print:opacity-100">
                  {place.label}
                </span>
              </li>
            ))}
            {more > 0 ? (
              <li className="relative -ml-3">
                <button type="button" onClick={onOpen} aria-label={`${more} more`} className={cn("grid h-[72px] w-14 cursor-pointer place-items-center rounded-xl border-[3px] border-white bg-paper text-sm font-semibold text-ink shadow-[0_4px_14px_rgb(0_0_0/0.28)]", FOCUS)}>
                  +{more}
                </button>
              </li>
            ) : null}
          </ul>
          <button type="button" onClick={onOpen} className={cn("max-w-40 cursor-pointer truncate rounded-md text-left text-sm font-semibold text-ink", FOCUS)}>
            {title}
          </button>
        </div>
      ) : null}

      {reference ? (
        <span className="group/ref relative">
          <button type="button" onClick={onOpenReference} aria-label="Watch the reference video" className={cn("relative grid h-[72px] w-[42px] cursor-pointer place-items-center overflow-hidden rounded-xl bg-black text-white ring-1 ring-ink/15", FOCUS)}>
            {reference.src ? <video src={reference.src} muted loop autoPlay playsInline className="absolute inset-0 size-full object-cover motion-reduce:hidden" /> : null}
            {reference.loading ? (
              <Spinner className="relative size-4" />
            ) : (
              <span className="absolute bottom-1 left-1/2 grid size-5 -translate-x-1/2 place-items-center rounded-full bg-black/60">
                <PlatformLogo platform={reference.platform} colour={false} className="size-2.5" />
              </span>
            )}
          </button>
          <button type="button" onClick={onRemoveReference} aria-label="Remove the reference video" className={cn(REMOVE, "-right-1.5 -top-1.5 group-hover/ref:opacity-100")}>
            <X aria-hidden />
          </button>
        </span>
      ) : null}
    </div>
  );
}
