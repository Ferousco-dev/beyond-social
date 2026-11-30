"use client";

import { useEffect, useRef } from "react";

import { watchJob, type JobSocketHandlers } from "@/lib/go-api/job-socket";

/**
 * Live updates for one job while `active`, over the Go API's WebSocket (see
 * watchJob). The handlers may change on every render without reconnecting,
 * and the socket is always closed when the job changes or the screen closes.
 */
export function useJobSocket({ jobId, active, ...handlers }: { jobId: string | null; active: boolean } & JobSocketHandlers): void {
  const latest = useRef(handlers);
  latest.current = handlers;
  useEffect(() => {
    if (!jobId || !active) return;
    return watchJob(jobId, {
      onUpdate: (job) => latest.current.onUpdate(job),
      onResync: () => latest.current.onResync(),
      onConnection: (connected) => latest.current.onConnection(connected),
    });
  }, [jobId, active]);
}
