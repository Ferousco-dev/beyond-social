/**
 * A status read that failed because the API was slow, asleep or busy says
 * nothing about the job, which is still running and already paid for. The
 * wait tries again instead of telling the person it failed. A real answer
 * (not found, not yours, signed out) still ends the wait.
 */
export function isPassingReadFailure(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}
