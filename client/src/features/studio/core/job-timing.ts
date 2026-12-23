/**
 * How long the editor waits for a paid music, voiceover or AI scene job. The server keeps
 * such a job going for up to 30 minutes (maxJobAge in
 * server/internal/transform/processor.go) and only then refunds it, so the
 * editor waits a minute longer. Giving up sooner would tell the person to try
 * again, and pay again, for a job that is still being made.
 */
export const EDITOR_JOB_WAIT_MS = 31 * 60_000;
