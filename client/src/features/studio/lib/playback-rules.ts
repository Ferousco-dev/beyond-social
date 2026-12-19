/** What playback needs to know about one clip's element at this moment. */
export interface ClipState {
  readonly kind: "video" | "audio";
  readonly hasSource: boolean;
  readonly seeking: boolean;
  readonly readyState: number;
  readonly failed: boolean;
}

/**
 * Whether this clip should pause the clock while it loads. Only a picture is
 * worth waiting for. A sound that holds the clock keeps playing anyway, runs
 * ahead, and is pulled back again and again, which is heard as stutter.
 */
export function holdsClock(clip: ClipState): boolean {
  return clip.kind === "video" && clip.hasSource && !clip.failed && (clip.seeking || clip.readyState < 3);
}

/**
 * How far a playing clip may drift before it is moved. A sound that is moved
 * clicks, and a bed of music a moment off is not heard, so sound gets more room.
 */
export function driftAllowed(kind: "video" | "audio"): number {
  return kind === "audio" ? 0.5 : 0.25;
}
