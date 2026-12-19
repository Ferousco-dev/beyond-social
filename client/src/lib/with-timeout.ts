/** Thrown when a call takes longer than it was given. */
export class TimedOut extends Error {
  constructor() {
    super("timed out");
    this.name = "TimedOut";
  }
}

/**
 * The call's answer, or TimedOut once `ms` passes, so a stalled network never
 * leaves a screen spinning for good.
 */
export function withTimeout<T>(call: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimedOut()), ms);
  });
  return Promise.race([call, limit]).finally(() => clearTimeout(timer));
}
