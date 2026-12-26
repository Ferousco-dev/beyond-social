"use client";

import { useRef, useState } from "react";

import { type SavedReference } from "@/features/asset-library/types";
import { waitForJob } from "@/lib/go-api/wait-for-job";
import { useOnMount } from "@/lib/hooks/use-page-effects";

import { readVideoCopy, startVideoCopy, type CopyState } from "./copy-actions";
import { pastedEmbedUrl } from "./pasted-embed";
import { type BoxReference } from "./start-video";
import { videoLinkProblem } from "./video-link";

const COPY_WAIT_MS = 4 * 60 * 1000;
const TOO_SLOW: CopyState = { status: "error", message: "Getting the video took too long. Try again." };

export interface ShownReference extends BoxReference {
  readonly name: string;
  readonly platform: "tiktok" | "instagram" | "youtube";
  /** Our own copy, once it can play. */
  readonly src: string | null;
  /** The site's own player, for YouTube, which gives no file to copy. */
  readonly embed: string | null;
  readonly loading: boolean;
}

function platformOf(url: string): "tiktok" | "instagram" | "youtube" {
  const host = new URL(url).hostname;
  if (host.endsWith("tiktok.com")) return "tiktok";
  return host.endsWith("instagram.com") ? "instagram" : "youtube";
}

/** A video saved on an asset, ready to show. `src` is a link to our copy, once it is known. */
export function savedReference(saved: SavedReference, src: string | null): ShownReference {
  const { url, key, media_id: mediaId } = saved;
  return { key, url, name: "Reference video", platform: platformOf(url), src, embed: mediaId ? null : pastedEmbedUrl(url), loading: false, ...(mediaId ? { mediaId } : {}) };
}

/** The one video whose style is copied: a pasted link we fetch and show. `onReady` runs once it can be used. */
export function useReference(onReady?: (reference: BoxReference) => void) {
  const [reference, setReference] = useState<ShownReference | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const current = useRef<string | null>(null);

  useOnMount(() => () => {
    current.current = null;
  });

  function begin(next: ShownReference): void {
    current.current = next.key;
    setProblem(null);
    setReference(next);
  }

  function clear(message: string | null = null): void {
    current.current = null;
    setReference(null);
    setProblem(message);
  }

  function settle(key: string, change: Partial<ShownReference>): void {
    if (current.current === key) setReference((shown) => (shown?.key === key ? { ...shown, ...change, loading: false } : shown));
  }

  /** Returns why the link cannot be used, or null once it is being fetched. */
  function addLink(text: string): string | null {
    const wrong = videoLinkProblem(text);
    if (wrong) return wrong;
    const typed = text.trim();
    const url = /^https?:\/\//iu.test(typed) ? typed.replace(/^http:/iu, "https:") : `https://${typed}`;
    const key = crypto.randomUUID();
    const platform = platformOf(url);
    const loading = platform !== "youtube";
    begin({ key, url, name: "Reference video", platform, src: null, embed: loading ? null : pastedEmbedUrl(url), loading });
    if (loading) void copyLink(key, url);
    else onReady?.({ key, url });
    return null;
  }

  async function copyLink(key: string, url: string): Promise<void> {
    const alive = (): boolean => current.current === key;
    try {
      const started = await startVideoCopy({ url, key: `copy:${key}` });
      if (started.status !== "ok") {
        if (alive()) clear(started.message);
        return;
      }
      const done = await waitForJob({
        jobId: started.jobId,
        check: () => readVideoCopy(started.jobId),
        isDone: (state) => state.status !== "working" && state.status !== "unread",
        timeoutMs: COPY_WAIT_MS,
        alive,
      });
      if (!alive()) return;
      const result = done === null || done.status === "unread" ? TOO_SLOW : done;
      if (result.status === "ready") {
        settle(key, { src: result.url, mediaId: result.mediaId });
        onReady?.({ key, url, mediaId: result.mediaId });
      }
      else clear(result.status === "error" ? result.message : null);
    } catch {
      if (alive()) clear("The video could not be fetched. Try again.");
    }
  }

  return { reference, problem, addLink, clear };
}
