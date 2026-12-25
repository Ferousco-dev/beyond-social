"use client";

import { useRef, useState } from "react";

import { Plus } from "@/components/icons";
import { Spinner } from "@/components/ui/spinner";
import { uploadGroupFile } from "@/features/asset-groups/upload";
import { createLibraryAsset } from "@/features/asset-library/actions";
import type { LibraryAsset } from "@/features/asset-library/types";
import { invalidateLibrary } from "@/features/asset-library/use-library";

import { placeLabel } from "./add-place";

/**
 * Adds photos or videos of a place straight from the form. Each is saved to
 * the library as a place, so it can be picked again next time.
 */
export function AddPlaceButton({ onAdded }: { onAdded: (assets: readonly LibraryAsset[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(files: readonly File[]): Promise<void> {
    setBusy(true);
    setError(null);
    const saved: LibraryAsset[] = [];
    for (const [index, file] of files.entries()) {
      const uploaded = await uploadGroupFile(file);
      const created = uploaded.status === "ok" ? await createLibraryAsset({ kind: "environment", label: placeLabel(file.name, index), mediaId: uploaded.mediaId }) : uploaded;
      if (created.status === "ok") saved.push(created.asset);
      else setError(created.status === "unconfigured" ? "Saving is not available right now. Try again in a few minutes." : created.message);
    }
    if (saved.length > 0) {
      invalidateLibrary();
      onAdded(saved);
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <input
        ref={input}
        type="file"
        accept="image/*,video/*"
        multiple
        hidden
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length > 0) void save(files);
        }}
      />
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className="btn btn-secondary btn-sm self-start">
        {busy ? <Spinner className="size-4" /> : <Plus className="size-4" aria-hidden />}
        {busy ? "Saving the place…" : "Add photos of the place"}
      </button>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
