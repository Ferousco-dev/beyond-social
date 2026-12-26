"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { type CSSProperties, type ReactNode } from "react";

import { Play, Plus } from "@/components/icons";
import { type LibraryAsset } from "@/features/asset-library/types";

import { PickedMedia } from "./picked-media";

const ITEM = "flex cursor-pointer items-center gap-3.5 rounded-2xl p-2 pr-5 text-[15px] font-medium outline-none data-[highlighted]:bg-cloud";
const STAGE = "relative block h-14 w-20 shrink-0 overflow-hidden rounded-xl bg-ink/[0.07]";
const at = (index: number): CSSProperties => ({ "--at": index }) as CSSProperties;

/** The plus button: what can go in the video, each shown happening. */
export function AddMenu({ places, onAssets, onReference, onImport }: { places: readonly LibraryAsset[]; onAssets: () => void; onReference: () => void; onImport: () => void }): ReactNode {
  const cover = places[0];
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger aria-label="Add to this video" className="group grid size-10 cursor-pointer place-items-center rounded-full text-ink transition-colors hover:bg-paper focus-visible:bg-paper focus-visible:text-ink focus-visible:outline-none data-[state=open]:bg-paper [&_svg]:size-5">
        <Plus className="transition-transform duration-200 group-data-[state=open]:rotate-45 motion-reduce:transition-none" aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={18} className="z-50 min-w-64 origin-top-left rounded-3xl border border-hairline bg-paper p-1.5 text-ink shadow-card animate-in fade-in-0 zoom-in-95 motion-reduce:animate-none">
          <DropdownMenu.Item onSelect={onAssets} className={ITEM}>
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
            Use assets
          </DropdownMenu.Item>
          <DropdownMenu.Item onSelect={onReference} className={ITEM}>
            <span aria-hidden className={STAGE}>
              <span className="absolute left-2.5 top-1/2 grid h-10 w-[26px] -translate-y-1/2 place-items-center overflow-hidden rounded-md bg-black text-white">
                <Play className="size-3" />
                <span className="bs-add-play absolute inset-x-1 bottom-1 h-0.5 origin-left rounded-full bg-white" />
              </span>
              <span className="bs-add-copy absolute right-2.5 top-1/2 h-10 w-[26px] overflow-hidden rounded-md bg-primary">{cover ? <PickedMedia asset={cover} /> : null}</span>
            </span>
            Reference video
          </DropdownMenu.Item>
          <DropdownMenu.Item onSelect={onImport} className={ITEM}>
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
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
