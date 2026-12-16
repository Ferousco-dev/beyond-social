"use client";

import Image from "next/image";
import { useRef, useState, type ReactNode } from "react";

import { ImageIcon, Trash2, Upload } from "@/components/icons";

import { PICTURE_TYPES, uploadBlogPicture } from "../upload";

/** The post's cover picture: upload one, swap it, or take it off. */
export function CoverPicker({ value, onChange, onError }: { readonly value: string; readonly onChange: (src: string) => void; readonly onError: (message: string) => void }): ReactNode {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function pick(file: File | undefined): Promise<void> {
    if (!file) return;
    setBusy(true);
    const result = await uploadBlogPicture(file);
    setBusy(false);
    if (result.ok) onChange(result.src);
    else onError(result.message);
  }

  return (
    <div className="relative aspect-[16/7] overflow-hidden rounded-2xl border border-hairline bg-cloud/50">
      <input ref={input} type="file" accept={PICTURE_TYPES.join(",")} className="sr-only" tabIndex={-1} aria-hidden onChange={(event) => { void pick(event.target.files?.[0]); event.target.value = ""; }} />
      {value !== "" ? (
        <>
          <Image src={value} alt="Cover picture" fill unoptimized className="object-cover" />
          <div className="absolute bottom-3 right-3 flex gap-2">
            <button type="button" disabled={busy} onClick={() => input.current?.click()} className="btn btn-secondary btn-sm">
              <Upload className="size-4" aria-hidden /> {busy ? "Uploading…" : "Change"}
            </button>
            <button type="button" disabled={busy} onClick={() => onChange("")} className="btn btn-secondary btn-sm" aria-label="Remove the cover picture">
              <Trash2 className="size-4" aria-hidden />
            </button>
          </div>
        </>
      ) : (
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="flex size-full flex-col items-center justify-center gap-2 text-sm font-medium text-ink-soft transition-colors hover:bg-cloud hover:text-ink">
          <ImageIcon className="size-6" aria-hidden />
          {busy ? "Uploading…" : "Add a cover picture"}
        </button>
      )}
    </div>
  );
}
