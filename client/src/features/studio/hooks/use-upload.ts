"use client";

import { useCallback } from "react";

import { uploadGroupFile } from "@/features/asset-groups/upload";
import { standardType } from "@/lib/file-type";

import { type Asset } from "../core/types.ts";
import { addAsset } from "../core/ops.ts";
import { pendingId } from "../core/pending-media.ts";
import { mediaRef } from "../lib/media-ref";
import { probeDuration } from "../lib/media";
import { useStudio } from "../store/editor-store";

type AssetKind = Asset["kind"];

const kindOf = (type: string): AssetKind | null =>
  type.startsWith("video/") ? "video" : type.startsWith("audio/") ? "audio" : type.startsWith("image/") ? "image" : null;

/** Sends the file to the person's private storage, then swaps the stand-in for the real copy. */
async function sendInBackground(file: File, stand: string, local: string): Promise<void> {
  const store = useStudio.getState();
  store.countUpload(1);
  const fail = (message: string): void => {
    useStudio.getState().swapMedia(stand, null);
    useStudio.getState().setNotice(message);
    URL.revokeObjectURL(local);
  };
  try {
    const stored = await uploadGroupFile(file);
    if (stored.status !== "ok") return fail(`${file.name || "Your file"} did not upload, so it was taken off. ${stored.message}`);
    useStudio.getState().setMediaUrls({ [stored.mediaId]: local });
    useStudio.getState().swapMedia(stand, mediaRef(stored.mediaId));
  } catch {
    fail(`${file.name || "Your file"} did not upload, so it was taken off. Check your connection and try again.`);
  } finally {
    useStudio.getState().countUpload(-1);
  }
}

/**
 * Adds a file to the project at once, shown from the device's own copy, and
 * uploads it in the background. Returns the new asset, or null with a notice.
 */
export function useUpload(): { upload: (file: File, only: AssetKind) => Promise<Asset | null>; busy: boolean } {
  const busy = useStudio((s) => s.uploads > 0);

  const upload = useCallback(async (file: File, only: AssetKind): Promise<Asset | null> => {
    const kind = kindOf(standardType(file.type, file.name));
    if (kind !== only) {
      useStudio.getState().setNotice(`Pick a ${only} file.`);
      return null;
    }
    const id = pendingId(crypto.randomUUID());
    const local = URL.createObjectURL(file);
    let duration: number | undefined;
    if (kind !== "image") {
      duration = await probeDuration(local, file).catch(() => undefined);
      if (!duration) useStudio.getState().setNotice("This browser could not read that file's length, so it is placed as 3 seconds.");
    }
    useStudio.getState().setMediaUrls({ [id]: local });
    const asset: Asset = { src: mediaRef(id), name: file.name.slice(0, 120) || "Upload", kind, ...(duration ? { duration } : {}) };
    if (useStudio.getState().edit((p) => addAsset(p, asset)) !== null) {
      URL.revokeObjectURL(local);
      return null;
    }
    void sendInBackground(file, asset.src, local);
    return asset;
  }, []);

  return { upload, busy };
}
