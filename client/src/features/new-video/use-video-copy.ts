"use client";

import { useCallback, useRef, useState } from "react";

import { type DiscoverPost } from "@/features/discover/types";
import { waitForJob } from "@/lib/go-api/wait-for-job";

import { readVideoCopy, startVideoCopy, type CopyState } from "./copy-actions";
import { copyKey } from "./reference-choice";

export type VideoCopy = { readonly status: "idle" } | CopyState;

const COPY_WAIT_MS = 4 * 60 * 1000;
const TOO_SLOW: CopyState = { status: "error", message: "Getting the video took too long. Try again." };

/** YouTube gives no file to copy, so its own player is used instead. */
export function canCopy(post: DiscoverPost): boolean {
  return post.platform !== "youtube";
}

/**
 * Our own copy of a post, fetched on demand, so it plays in our player and can
 * be trimmed. track goes on the element that shows it: once that element is
 * gone, nothing more is waited for.
 */
export function useVideoCopy(post: DiscoverPost): {
  copy: VideoCopy;
  fetchCopy: () => void;
  track: () => () => void;
} {
  const [copy, setCopy] = useState<VideoCopy>({ status: "idle" });
  const live = useRef(true);
  const started = useRef(false);

  const track = useCallback(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const fetchCopy = useCallback(() => {
    if (started.current || !canCopy(post)) return;
    started.current = true;
    setCopy({ status: "working", progress: 0 });
    const settle = (state: CopyState): void => {
      if (!live.current) return;
      if (state.status === "error") started.current = false;
      setCopy(state);
    };
    void startVideoCopy({ url: post.url, key: copyKey(post) })
      .then(async (start) => {
        if (start.status !== "ok") return settle(start);
        const done = await waitForJob({
          jobId: start.jobId,
          check: async () => {
            const state = await readVideoCopy(start.jobId);
            if (state.status === "working") settle(state);
            return state;
          },
          isDone: (state) => state.status !== "working" && state.status !== "unread",
          timeoutMs: COPY_WAIT_MS,
          alive: () => live.current,
        });
        settle(done === null || done.status === "unread" ? TOO_SLOW : done);
      })
      .catch(() => settle({ status: "error", message: "The video could not be fetched. Try again." }));
  }, [post]);

  return { copy, fetchCopy, track };
}
