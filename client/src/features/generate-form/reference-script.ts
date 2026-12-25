"use client";

import { useCallback, useRef, useState } from "react";

import { useOnMount } from "@/lib/hooks/use-page-effects";

import { readAnalysis, startAnalysis, type AnalysisContent } from "@/features/new-video/actions";
import { waitForJob } from "@/lib/go-api/wait-for-job";


/** Where a chosen reference video waits for the form, which writes the script from it in the background. */
import { COPY_KEY } from "./draft";

export const REFERENCE_KEY = COPY_KEY;
const MAX_WAIT_MS = 8 * 60 * 1000;

export interface ReferenceRequest {
  /** The video to write a script from. Absent when an analysis already running is picked back up. */
  readonly url?: string;
  /** One key per choice, so the form opening twice cannot start the analysis, or pay for it, twice. */
  readonly key?: string;
  /** An analysis already started, for a draft reopened from the sidebar. */
  readonly jobId?: string;
  /** Our stored copy of the video, so it is not downloaded a second time. */
  readonly mediaId?: string;
  /** The part of the video chosen, in seconds. Absent means all of it. */
  readonly clipStart?: number;
  readonly clipEnd?: number;
  /** The length asked for. Absent means the script decides it. */
  readonly seconds?: number;
}

const num = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined);

export type ReferenceState =
  | { readonly phase: "idle" }
  | { readonly phase: "working"; readonly progress: number }
  | { readonly phase: "ready" }
  | { readonly phase: "failed"; readonly message: string };

/**
 * Reads the waiting request and writes the script from it, reporting through
 * `setState`. `cancelled` turns true once the form closes or a retry starts a
 * newer run, and from then on nothing is reported.
 */
function analyse(
  cancelled: () => boolean,
  setState: (update: ReferenceState | ((current: ReferenceState) => ReferenceState)) => void,
  ready: { readonly current: (analysis: AnalysisContent, seconds: number | null) => void },
  kept: { readonly current: (mediaId: string) => void },
): void {
  let request: ReferenceRequest | null = null;
  try {
    const raw = window.localStorage.getItem(REFERENCE_KEY);
    request = raw ? (JSON.parse(raw) as ReferenceRequest) : null;
  } catch {
    request = null;
  }
  if (!request) return;
  const { url, key, jobId } = request;
  const mediaId = typeof request.mediaId === "string" ? request.mediaId : undefined;
  const clipStart = num(request.clipStart);
  const clipEnd = num(request.clipEnd);
  const seconds = num(request.seconds) ?? null;
  if (typeof jobId !== "string" && (typeof url !== "string" || typeof key !== "string")) return;
  setState({ phase: "working", progress: 0 });

  const fail = (message: string): void => {
    if (!cancelled()) setState({ phase: "failed", message });
  };
  const finish = (analysis: AnalysisContent): void => {
    if (cancelled()) return;
    try {
      window.localStorage.removeItem(REFERENCE_KEY);
    } catch {
      // Nothing to clear.
    }
    ready.current(analysis, seconds);
    setState({ phase: "ready" });
  };

  void (typeof jobId === "string" ? readAnalysis(jobId) : startAnalysis({ url: url ?? "", mediaId, clipStart, clipEnd, idempotencyKey: key ?? "" }))
    .then(async (started) => {
      if (cancelled()) return;
      if (started.status === "unconfigured") return fail("Script writing is not available right now.");
      if (started.status === "error") return fail(started.message);
      if (started.status === "ok" && started.job.analysis) return finish(started.job.analysis);
      if (started.status === "ok" && started.job.state === "failed") return fail(started.job.error ?? "The video could not be analysed.");
      const waitFor = started.status === "ok" ? started.job.id : jobId;
      if (typeof waitFor !== "string") return fail("The script could not be started. Try again.");
      const done = await waitForJob({
        jobId: waitFor,
        check: async () => {
          const result = await readAnalysis(waitFor);
          if (result.status === "ok") setState((current) => (current.phase === "working" ? { phase: "working", progress: result.job.progress } : current));
          if (result.status === "ok" && result.job.sourceMediaId && !cancelled()) kept.current(result.job.sourceMediaId);
          return result;
        },
        isDone: (result) => result.status !== "unread" && (result.status !== "ok" || result.job.analysis !== null || result.job.state === "failed"),
        timeoutMs: MAX_WAIT_MS,
        alive: () => !cancelled(),
      });
      if (cancelled()) return;
      if (done === null || done.status === "unread") return fail("Writing the script is taking too long. Try again.");
      if (done.status !== "ok") return fail(done.status === "unconfigured" ? "Script writing is not available right now." : done.message);
      if (done.job.analysis) return finish(done.job.analysis);
      fail(done.job.error ?? "The video could not be analysed.");
    })
    .catch(() => fail("The script could not be started. Try again."));
}

/**
 * Writes the script from a reference video while the person fills in the rest of
 * the form, so nobody waits on a loading screen. The request is kept in storage
 * until it finishes, so a reload carries on instead of losing it.
 */
export function useReferenceScript(
  onReady: (analysis: AnalysisContent, seconds: number | null) => void,
  onKept: (mediaId: string) => void = () => undefined,
): { state: ReferenceState; retry: () => void; dismiss: () => void } {
  const [state, setState] = useState<ReferenceState>({ phase: "idle" });
  const ready = useRef(onReady);
  ready.current = onReady;
  const kept = useRef(onKept);
  kept.current = onKept;

  const runs = useRef(0);
  const begin = useCallback(() => {
    runs.current += 1;
    const run = runs.current;
    analyse(() => runs.current !== run, setState, ready, kept);
  }, []);
  useOnMount(() => {
    begin();
    return () => {
      runs.current += 1;
    };
  });

  const retry = useCallback(() => {
    try {
      const raw = window.localStorage.getItem(REFERENCE_KEY);
      const request = raw ? (JSON.parse(raw) as ReferenceRequest) : null;
      if (request) window.localStorage.setItem(REFERENCE_KEY, JSON.stringify({ ...request, key: crypto.randomUUID() }));
    } catch {
      // The same key is tried again.
    }
    begin();
  }, [begin]);

  const dismiss = useCallback(() => {
    try {
      window.localStorage.removeItem(REFERENCE_KEY);
    } catch {
      // Nothing to clear.
    }
    setState({ phase: "idle" });
  }, []);

  return { state, retry, dismiss };
}
