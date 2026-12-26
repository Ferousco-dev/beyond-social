import { readAnalysis, startAnalysis, type AnalysisContent } from "@/features/new-video/actions";
import { waitForJob } from "@/lib/go-api/wait-for-job";

import { startPastFailures } from "./past-failures";
import { type AskReference } from "./saved";

const MAX_WAIT_MS = 8 * 60 * 1000;

export type Watched = { readonly ok: true; readonly analysis: AnalysisContent; readonly mediaId?: string } | { readonly ok: false; readonly message: string; readonly code?: string };

const failed = (message: string, code?: string): Watched => ({ ok: false, message, ...(code ? { code } : {}) });

/** Has the reference video watched, once per key: opening the page again picks the same watch back up and pays nothing more. */
export async function watchReference(reference: AskReference, alive: () => boolean): Promise<Watched> {
  const started = await startPastFailures(reference.key, (idempotencyKey) => startAnalysis({ url: reference.url, ...(reference.mediaId ? { mediaId: reference.mediaId } : {}), idempotencyKey }));
  if (started.status === "error") return failed(started.message, started.code);
  if (started.status !== "ok") return failed("The reference video could not be watched right now. Try again.");
  const done = started.job.analysis
    ? started
    : await waitForJob({
        jobId: started.job.id,
        check: () => readAnalysis(started.job.id),
        isDone: (result) => result.status !== "unread" && (result.status !== "ok" || result.job.analysis !== null || result.job.state === "failed"),
        timeoutMs: MAX_WAIT_MS,
        alive,
      });
  if (done === null || done.status === "unread") return failed("Watching the reference video took too long. Try again.");
  if (done.status !== "ok") return failed(done.status === "error" ? done.message : "The reference video could not be watched right now. Try again.");
  const { analysis } = done.job;
  if (!analysis) return failed(done.job.error ?? "The reference video could not be watched. Try another one.");
  const mediaId = reference.mediaId ?? analysis.referenceMediaId;
  return { ok: true, analysis, ...(mediaId ? { mediaId } : {}) };
}
