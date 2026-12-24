"use client";

import { ArrowUp, Plus, X } from "@/components/icons";

import { type LibraryAsset } from "@/features/asset-library/types";

import { LibraryPicker } from "./library-picker";
import { MAX_SHOTS, type MoreShot } from "./types";

const NOUN = { face: "Person", environment: "Place" } as const;

const iconButton =
  "inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-cloud hover:text-ink disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent";

/**
 * More people and places, in the order they appear. Each one starts its own
 * clip, so an estate agent can walk through every room of a house.
 */
export function MoreShots({
  shots,
  assets,
  onChange,
}: {
  shots: readonly MoreShot[];
  assets: readonly LibraryAsset[];
  onChange: (shots: MoreShot[]) => void;
}) {
  if (shots.length === 0) return null;
  const counted = (index: number, kind: MoreShot["kind"]): number =>
    shots.slice(0, index + 1).filter((shot) => shot.kind === kind).length + 1;

  const set = (index: number, assetId: string): void =>
    onChange(
      shots.map((shot, at) => (at === index ? { ...shot, assetId } : shot)),
    );
  const remove = (index: number): void =>
    onChange(shots.filter((_, at) => at !== index));
  const raise = (index: number): void => {
    const next = [...shots];
    const [moved] = next.splice(index, 1);
    if (moved) next.splice(index - 1, 0, moved);
    onChange(next);
  };

  return (
    <div className="flex flex-col gap-3">
      {shots.map((shot, index) => (
        <div key={`${index}-${shot.kind}`} className="flex items-end gap-1">
          <div className="min-w-0 flex-1">
            <LibraryPicker
              kind={shot.kind}
              title={`${NOUN[shot.kind]} ${counted(index, shot.kind)}`}
              assets={assets.filter((asset) => usableFor(shot.kind, asset))}
              value={shot.assetId}
              onChange={(asset) => set(index, asset?.id ?? "")}
            />
          </div>
          <button
            type="button"
            onClick={() => raise(index)}
            disabled={index === 0}
            aria-label="Move up"
            className={iconButton}
          >
            <ArrowUp className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => remove(index)}
            aria-label={`Remove ${NOUN[shot.kind].toLowerCase()}`}
            className={iconButton}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      ))}
    </div>
  );
}

/** Adds one more place or person to the video, until it holds as many shots as it can. */
export function AddShotButtons({
  shots,
  assets,
  used,
  onChange,
}: {
  shots: readonly MoreShot[];
  assets: readonly LibraryAsset[];
  used: number;
  onChange: (shots: MoreShot[]) => void;
}) {
  const kinds = (["environment", "face"] as const).filter((kind) => assets.some((asset) => asset.kind === kind && usableFor(kind, asset)));
  if (kinds.length === 0 || used + shots.length >= MAX_SHOTS) return null;
  return (
    <div className="flex items-center gap-1">
      {kinds.map((kind) => (
        <button
          key={kind}
          type="button"
          onClick={() => onChange([...shots, { kind, assetId: "" }])}
          aria-label={`Add a ${NOUN[kind].toLowerCase()}`}
          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-medium text-ink-soft transition-colors hover:bg-cloud hover:text-ink [&_svg]:size-3.5"
        >
          <Plus aria-hidden />
          {NOUN[kind]}
        </button>
      ))}
    </div>
  );
}

/** A person starts a clip from a picture; a place can also be a video, which plays as it is. */
function usableFor(kind: MoreShot["kind"], asset: LibraryAsset): boolean {
  return asset.file_kind === "image" || (kind === "environment" && asset.file_kind === "video");
}
