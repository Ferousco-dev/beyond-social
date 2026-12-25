import { instagramEmbedUrl } from "../../lib/instagram/url.ts";
import { parseTikTokPost, tikTokEmbedUrl } from "../../lib/tiktok/url.ts";
import { youTubeEmbedUrl } from "../../lib/youtube/url.ts";

/** The platform's own player for a pasted TikTok, Instagram or YouTube link, so it plays at once. Null for anything else. */
export function pastedEmbedUrl(link: string): string | null {
  const tikTok = parseTikTokPost(link.trim());
  if (tikTok) return tikTokEmbedUrl(tikTok.videoId);
  let parsed: URL;
  try {
    parsed = new URL(link.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  const host = parsed.hostname.toLowerCase().replace(/^(www|m)\./, "");
  const parts = parsed.pathname.split("/").filter(Boolean);
  if (host === "instagram.com" && (parts[0] === "reel" || parts[0] === "reels" || parts[0] === "p") && parts[1]) return instagramEmbedUrl(parts[1]);
  if (host === "youtu.be" && parts[0]) return youTubeEmbedUrl(parts[0]);
  if (host === "youtube.com") {
    if (parts[0] === "shorts" && parts[1]) return youTubeEmbedUrl(parts[1]);
    const id = parsed.searchParams.get("v");
    if (parts[0] === "watch" && id) return youTubeEmbedUrl(id);
  }
  return null;
}
