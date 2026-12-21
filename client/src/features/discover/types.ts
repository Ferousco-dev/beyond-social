import { type ScrapePlatform } from "@/lib/social-scrape/types";

/** One post as the scroller shows it, from whichever platform it came from. */
export interface DiscoverPost {
  /**
   * Which platform this came from. Carried per post rather than held once for
   * the feed, because the card needs it to embed the right player and to name
   * the link out.
   */
  readonly platform: ScrapePlatform;
  readonly videoId: string;
  readonly handle: string;
  readonly url: string;
  /** Short-lived platform file URL used for direct in-page playback when available. */
  readonly playbackUrl: string | null;
  readonly caption: string;
  /** As the platform reported it. Null when unreported, and never estimated. */
  readonly viewCount: number | null;
  /** Poster frame, from the scrape or the public oEmbed endpoint. Null when unavailable. */
  readonly thumbnailUrl: string | null;
  /** Whether the thumbnail shows a person. Null until classified. */
  readonly showsPerson: boolean | null;

  /*
   * The rest of what the Research API reported, carried so a post can be
   * analysed without searching for it again. All nullable: the API returns what
   * the granted scope allows and omits the rest.
   */
  readonly likeCount: number | null;
  readonly commentCount: number | null;
  readonly shareCount: number | null;
  readonly durationSeconds: number | null;
  readonly hashtags: readonly string[];
  /** TikTok's own transcription of the speech, when it gave us one. */
  readonly transcript: string | null;
  /**
   * The Go API's id for this video, which is what a transformation is started
   * from. Null for posts that did not come through a stored discovery.
   */
  readonly discoveryVideoId: string | null;
}

export type DiscoverResult =
  /** The search is running on the API; wait for it with waitForDiscovery. */
  | { status: "started"; id: string }
  /** No search credentials, which is a different problem from finding nothing. */
  | { status: "unconfigured" }
  | { status: "error"; message: string; code?: string };

/** Where a started search is, as the browser reads it. */
export type DiscoverProgress =
  | { status: "running" }
  | { status: "ok"; posts: readonly DiscoverPost[] }
  | { status: "error"; message: string };
