"use client";

import { type CSSProperties, type ReactNode } from "react";

import { Play } from "@/components/icons";
import { type LibraryAsset } from "@/features/asset-library/types";
import { useIndustry } from "@/features/industry/industry-context";

import { PickedMedia } from "./picked-media";

const STAGE = "relative block h-16 w-24 shrink-0 overflow-hidden rounded-xl bg-ink/[0.06]";
const START =
  "flex cursor-pointer flex-col items-center gap-3 rounded-3xl border border-hairline bg-paper px-2 pb-4 pt-4 text-center text-sm font-semibold leading-tight text-ink transition-colors hover:border-ink/20 hover:bg-cloud focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
const at = (index: number): CSSProperties => ({ "--at": index }) as CSSProperties;

/** What a video can start from, always in view and each shown happening. */
export function StartButtons({ places, first, onAssets, onReference, onImport }: { places: readonly LibraryAsset[]; /** They have no property yet, so the first button adds one. */ first: boolean; onAssets: () => void; onReference: () => void; onImport: () => void }): ReactNode {
  const { words } = useIndustry();
  const cover = places[0];
  return (
    <div role="group" aria-label="Start from" className="grid grid-cols-3 gap-2 sm:gap-3">
      <button type="button" onClick={onAssets} className={START}>
        <span aria-hidden className={STAGE}>
          {[2, 1, 0].map((index) => {
            const place = places[index % Math.max(places.length, 1)];
            return (
              <span key={index} className="bs-add-card absolute left-1/2 top-1/2 h-10 w-8 overflow-hidden rounded-md border border-white/60 bg-cloud" style={at(index)}>
                {place ? <PickedMedia asset={place} /> : null}
              </span>
            );
          })}
        </span>
        {first ? `Add your ${words.one}` : "Use assets"}
      </button>
      <button type="button" onClick={onReference} className={START}>
        <span aria-hidden className={STAGE}>
          <span className="absolute left-2.5 top-1/2 grid h-10 w-[26px] -translate-y-1/2 place-items-center overflow-hidden rounded-md bg-black text-white">
            <Play className="size-3" />
            <span className="bs-add-play absolute inset-x-1 bottom-1 h-0.5 origin-left rounded-full bg-white" />
          </span>
          <span className="bs-add-copy absolute right-2.5 top-1/2 h-10 w-[26px] overflow-hidden rounded-md bg-primary">{cover ? <PickedMedia asset={cover} /> : null}</span>
        </span>
        Reference video
      </button>
      <button type="button" onClick={onImport} className={START}>
        <span aria-hidden className={STAGE}>
          <span className="absolute left-1/2 top-1/2 h-10 w-14 -translate-x-1/2 -translate-y-1/2 rounded-lg border-[1.5px] border-dashed border-ink/30" />
          {[0, 1].map((index) => (
            <span key={index} className="bs-add-drop absolute top-1/2 h-7 w-[22px] rounded-[5px] bg-primary" style={{ ...at(index), left: `${28 + index * 26}%` }}>
              <span className="absolute right-1 top-1 size-1.5 rounded-full bg-white/80" />
              <span className="absolute inset-x-0 bottom-0 h-3 bg-white/45 [clip-path:polygon(0_100%,40%_20%,65%_60%,80%_40%,100%_100%)]" />
            </span>
          ))}
        </span>
        Import your own
      </button>
    </div>
  );
}
