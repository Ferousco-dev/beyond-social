/** The platforms trending search covers. A pasted link can only be TikTok or Instagram. */
export const SCRAPE_PLATFORMS = ["tiktok", "instagram", "youtube"] as const;
export type ScrapePlatform = (typeof SCRAPE_PLATFORMS)[number];
