/** The states a check on a generating video can come back with. */
export type CheckState = "working" | "done" | "failed" | "error";

/**
 * What a check on a generating video means. "error" is the check itself failing (the server was
 * asleep or the connection dropped), which says nothing about the video, so watching goes on.
 * Only the provider saying it failed marks the video failed: that is saved to the project and
 * stops all watching, so a single dropped check during a render of several minutes must not do it.
 */
export function watchStep(state: CheckState): "failed" | "bring-in" | "keep-watching" {
  if (state === "failed") return "failed";
  if (state === "done") return "bring-in";
  return "keep-watching";
}
