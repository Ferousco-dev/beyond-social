"use client";

import { type ReactNode } from "react";

import { usable } from "@/features/asset-library/group-video";
import { type LibraryAsset } from "@/features/asset-library/types";
import { OptionSheet } from "@/features/new-video/components/option-sheet";
import { PickedMedia } from "@/features/new-video/components/picked-media";
import { cn } from "@/lib/utils";

/** The person's saved photos, to put another one on a line. Photos already in the video come first. */
export function PictureSheet({ open, assets, current, used, onPick, onClose }: { open: boolean; assets: readonly LibraryAsset[]; current: string; used: readonly string[]; onPick: (asset: LibraryAsset) => void; onClose: () => void }): ReactNode {
  const photos = usable(assets).filter((asset) => asset.file_kind === "image");
  const ordered = [...photos.filter((asset) => used.includes(asset.media_id)), ...photos.filter((asset) => !used.includes(asset.media_id))];
  return (
    <OptionSheet open={open} title="Change picture" onClose={onClose}>
      <ul className="grid grid-cols-3 gap-3 pt-1 sm:grid-cols-4">
        {ordered.map((asset) => (
          <li key={asset.id}>
            <button type="button" onClick={() => onPick(asset)} aria-current={asset.media_id === current} className="group w-full cursor-pointer rounded-2xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              <span className={cn("relative block aspect-[3/4] overflow-hidden rounded-2xl bg-cloud", asset.media_id === current && "outline-2 outline-offset-2 outline-primary")}>
                <PickedMedia asset={asset} />
              </span>
              <span className="mt-1.5 block truncate text-xs font-semibold text-ink">{asset.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </OptionSheet>
  );
}
