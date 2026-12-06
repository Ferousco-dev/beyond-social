/**
 * The purchase key for retrying a failed video. It is made from the failed job, so a double
 * click, a second tab or a press after a slow reply all name the same purchase and the
 * server charges once. A successful retry gets a new job, and with it a new key. A retry the
 * server clearly refused (not enough credits, say) bought nothing, so the count of refusals
 * moves the key on and the next press is a fresh purchase.
 */
export const retryKey = (failedJobId: string, refusals = 0): string => `retry:${failedJobId}:${refusals}`;
