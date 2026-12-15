/**
 * Which chat reply is still wanted. A reply cannot be called back once asked,
 * so Stop makes every reply already on its way stale: when it arrives it is
 * dropped instead of changing the video.
 */
export interface ReplyRuns {
  /** Starts a reply and returns its ticket. */
  start: () => number;
  /** Drops every reply on its way. */
  stop: () => void;
  /** True while this reply is the one still wanted. */
  wanted: (ticket: number) => boolean;
}

export function replyRuns(): ReplyRuns {
  let latest = 0;
  return {
    start: () => {
      latest += 1;
      return latest;
    },
    stop: () => {
      latest += 1;
    },
    wanted: (ticket) => ticket === latest,
  };
}
