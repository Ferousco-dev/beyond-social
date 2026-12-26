"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { type ReactNode } from "react";

import { PlatformLogo } from "@/components/brand/platform-logo";
import { MoreHorizontal, Plus, Trash2, X } from "@/components/icons";
import { Spinner } from "@/components/ui/spinner";
import { type ShownReference } from "@/features/new-video/use-reference";
import { cn } from "@/lib/utils";

const SMALL = "inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-cloud hover:text-ink focus-visible:bg-cloud focus-visible:text-ink focus-visible:outline-none";
const ITEM = "flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-cloud";

/** The video an asset's movement follows, as a slim row beside its voice. */
export function ReferenceTile({
  reference,
  shared,
  onWatch,
  onAnother,
  onTakeOff,
  onDelete,
}: {
  reference: ShownReference;
  /** It is in every asset, so deleting it takes it out of all of them. */
  shared: boolean;
  onWatch: () => void;
  onAnother: () => void;
  onTakeOff: () => void;
  onDelete: () => void;
}): ReactNode {
  return (
    <li className={cn("flex min-w-56 items-center gap-3 rounded-full bg-paper p-1.5 pr-2", reference.loading && "opacity-70")}>
      <button
        type="button"
        onClick={onWatch}
        aria-label="Watch the reference video"
        className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-cloud text-ink hover:bg-ink/10 focus-visible:outline-2 focus-visible:outline-primary"
      >
        {reference.loading ? <Spinner className="size-4" /> : <PlatformLogo platform={reference.platform} className="size-4" />}
      </button>
      <p className="min-w-0 flex-1 truncate text-sm font-medium text-ink">Reference video</p>
      {reference.loading ? null : (
        <div className="flex shrink-0 items-center">
          <DropdownMenu.Root modal={false}>
            <DropdownMenu.Trigger aria-label="Options for the reference video" className={SMALL}>
              <MoreHorizontal className="size-4" aria-hidden />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-48 rounded-lg border border-hairline bg-paper p-1 text-ink shadow-card">
                <DropdownMenu.Item onSelect={onAnother} className={ITEM}>
                  <Plus className="size-4 text-ink-soft" aria-hidden />
                  Use another video
                </DropdownMenu.Item>
                <DropdownMenu.Item onSelect={onDelete} className={cn(ITEM, "text-destructive")}>
                  <Trash2 className="size-4" aria-hidden />
                  {shared ? "Delete from every asset" : "Delete"}
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
          <button type="button" onClick={onTakeOff} aria-label="Take the reference video off this asset" title="Take off this asset" className={SMALL}>
            <X className="size-4" aria-hidden />
          </button>
        </div>
      )}
    </li>
  );
}
