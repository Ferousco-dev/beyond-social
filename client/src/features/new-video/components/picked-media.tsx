"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";

import { ImageIcon, Mic } from "@/components/icons";
import { type LibraryAsset } from "@/features/asset-library/types";

/** A saved file filling its box: the picture, the video's first frame, or an icon for a voice or a file that did not load. */
export function PickedMedia({ asset }: { asset: LibraryAsset }): ReactNode {
  const [broken, setBroken] = useState<string | null>(null);
  const url = asset.url && asset.url !== broken ? asset.url : null;
  if (asset.file_kind === "image" && url) return <Image src={url} alt="" fill unoptimized sizes="160px" onError={() => setBroken(url)} className="object-cover" />;
  if (asset.file_kind === "video" && url) return <video src={url} muted playsInline preload="metadata" onError={() => setBroken(url)} className="size-full object-cover" />;
  const Icon = asset.file_kind === "audio" ? Mic : ImageIcon;
  return (
    <span className="grid size-full place-items-center text-ink-soft">
      <Icon className="size-5" aria-hidden />
    </span>
  );
}
