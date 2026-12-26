const MAX_PAST_FAILURES = 10;

interface Started {
  readonly status: string;
  readonly job?: { readonly id: string; readonly state: string };
}

/**
 * Starts paid work once per key, or picks up what the key already paid for.
 * Work that failed before gives its id to the next key, so it can be tried
 * again, and two tries at once still share one run.
 */
export async function startPastFailures<T extends Started>(key: string, start: (key: string) => Promise<T>): Promise<T> {
  let started = await start(key);
  for (let tries = 0; tries < MAX_PAST_FAILURES && started.status === "ok" && started.job?.state === "failed"; tries += 1) started = await start(`${key}:${started.job.id}`);
  return started;
}
