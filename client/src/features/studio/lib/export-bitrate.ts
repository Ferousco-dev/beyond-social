/** The largest video the server takes, matching KindVideo in server/internal/media/media.go. */
export const UPLOAD_LIMIT_BYTES = 100 * 1024 * 1024;

/** The sharpest picture asked for; short videos keep it. */
export const BEST_VIDEO_BITRATE = 8_000_000;

/** Below this the picture turns visibly blocky, so a longer video is let grow past the limit instead. */
export const LOWEST_VIDEO_BITRATE = 1_500_000;

/** Share of the limit the picture and sound may use; the rest covers the file's own bookkeeping and encoder overshoot. */
const HEADROOM = 0.85;

export interface ExportBitrate {
  readonly video: number;
  readonly fits: boolean;
}

/** Picks the picture quality so a finished export of this length stays under the upload limit when it can. */
export function exportBitrate(seconds: number, audioBitrate: number): ExportBitrate {
  const budget = (UPLOAD_LIMIT_BYTES * 8 * HEADROOM) / Math.max(seconds, 1) - audioBitrate;
  const video = Math.round(Math.min(BEST_VIDEO_BITRATE, Math.max(LOWEST_VIDEO_BITRATE, budget)));
  return { video, fits: budget >= LOWEST_VIDEO_BITRATE };
}
