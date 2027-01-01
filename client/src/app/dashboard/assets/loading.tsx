import { type ReactNode } from "react";

import { Plus } from "@/components/icons";

import { Bone } from "../_skeleton";

const PHOTOS = 3;

/**
 * The assets page while it loads, drawn as the page is (asset-library.tsx): the
 * title and its button, then people beside voices, and a shelf of photos.
 */
export default function AssetsLoading(): ReactNode {
  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8" aria-busy>
      <span className="sr-only">Loading your assets</span>
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-3xl">Assets</h1>
          <span aria-hidden className="btn btn-md animate-pulse bg-cloud text-transparent motion-reduce:animate-none">
            <Plus />
            Add property
          </span>
        </div>
        <div className="grid gap-x-4 gap-y-8 lg:grid-cols-2">
          <Shelf>
            <Tile round />
            <Bone className="size-24 shrink-0 rounded-2xl bg-primary/10" />
          </Shelf>
          <Shelf>
            <div className="flex h-13 w-56 items-center gap-3 rounded-full bg-paper p-1.5">
              <Bone className="size-10 shrink-0 rounded-full" />
              <Bone className="h-3.5 w-24 rounded-full" />
            </div>
          </Shelf>
        </div>
        <Shelf>
          <Bone className="size-24 shrink-0 rounded-2xl bg-primary/10" />
          {Array.from({ length: PHOTOS }, (_, photo) => (
            <Tile key={photo} />
          ))}
        </Shelf>
      </div>
    </div>
  );
}

/** A picture with its name under it. The face is round, like the real one. */
function Tile({ round = false }: { round?: boolean }): ReactNode {
  return (
    <div className="flex w-24 shrink-0 flex-col gap-1.5">
      <Bone className={`size-24 bg-ink/10 ${round ? "rounded-full" : "rounded-2xl"}`} />
      <div className="flex h-7 items-center">
        <Bone className="h-3 w-16 rounded-full bg-ink/10" />
      </div>
    </div>
  );
}

/** One heading with its card of tiles. */
function Shelf({ children }: { children: ReactNode }): ReactNode {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex h-6 items-center">
        <Bone className="h-4 w-20 rounded-full" />
      </div>
      <div className="flex flex-1 gap-3 overflow-hidden rounded-3xl bg-cloud p-4 sm:p-5">{children}</div>
    </div>
  );
}
