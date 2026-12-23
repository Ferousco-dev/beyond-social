/** The video length the pricing page counts in. */
export const SAMPLE_SECONDS = 30;

/**
 * Roughly how many videos of the sample length a number of credits makes, or
 * null when the price of a second is unknown or the credits do not cover one.
 */
export function videosFor(credits: number, secondCredits: number, seconds = SAMPLE_SECONDS): number | null {
  if (secondCredits <= 0 || seconds <= 0) return null;
  const videos = Math.floor(credits / (secondCredits * seconds));
  return videos >= 1 ? videos : null;
}

const BLURBS: Readonly<Record<string, string>> = {
  starter: "For one person getting started with video.",
  creator: "For a business that posts often, on more than one app.",
  studio: "For agencies and shops that need the most videos.",
};

/** Who a plan suits, in one line, so plans can be compared at a glance. */
export function planBlurb(planId: string): string {
  return BLURBS[planId] ?? "";
}
