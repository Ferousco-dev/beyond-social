/** What a status check said: still going, finished, failed, or could not be read this time. */
export type CheckedState = "working" | "done" | "failed" | "error";

/**
 * Only a real answer ends the wait. A check that could not be read (a slow
 * moment, a dropped connection) says nothing about the job, which is still
 * running and already paid for, so the wait simply tries again.
 */
export function jobSettled(state: CheckedState): boolean {
  return state === "done" || state === "failed";
}
