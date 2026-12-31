import { type Route } from "next";
import Link from "next/link";
import { type ReactNode } from "react";

import { Clapperboard, Trash2, X } from "@/components/icons";

import { MAX_GROUP_PLACES } from "../group-video";
import { videoOf } from "../tick";
import { type LibraryAsset } from "../types";

/** What is ticked in Assets, with the two things to do with it. It stays in reach while the page scrolls. */
export function TickedBar({ ticked, onClear, onDelete }: { ticked: readonly LibraryAsset[]; onClear: () => void; onDelete: () => void }): ReactNode {
  if (ticked.length === 0) return null;
  const tooMany = ticked.filter((file) => file.kind === "environment").length > MAX_GROUP_PLACES;
  return (
    <div role="region" aria-label="Picked" className="sticky bottom-24 sm:bottom-6 z-20 mx-auto flex max-w-full items-center gap-2 rounded-full border border-hairline bg-paper p-2 shadow-card">
      <button type="button" onClick={onClear} aria-label="Clear" className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-cloud hover:text-ink focus-visible:bg-cloud focus-visible:text-ink focus-visible:outline-none">
        <X className="size-4" aria-hidden />
      </button>
      <p aria-live="polite" className="whitespace-nowrap pr-2 text-sm font-semibold tabular-nums text-ink">
        {tooMany ? `Max ${MAX_GROUP_PLACES}` : `${ticked.length} picked`}
      </p>
      <button type="button" onClick={onDelete} aria-label={`Delete ${ticked.length} picked`} className="btn btn-secondary btn-md">
        <Trash2 aria-hidden />
        <span className="hidden sm:inline">Delete</span>
      </button>
      {tooMany ? (
        <button type="button" disabled className="btn btn-primary btn-md">
          <Clapperboard aria-hidden />
          Make a video
        </button>
      ) : (
        <Link href={videoOf(ticked) as Route} className="btn btn-primary btn-md">
          <Clapperboard aria-hidden />
          Make a video
        </Link>
      )}
    </div>
  );
}
