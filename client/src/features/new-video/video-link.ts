const HOSTS = ["tiktok.com", "instagram.com", "youtube.com", "youtu.be"];

/**
 * Why a pasted link cannot be used, or null when it can. Checked before
 * anything is sent, so a typo is caught in the box instead of after a wait.
 */
export function videoLinkProblem(text: string): string | null {
  const value = text.trim();
  if (value === "") return "Paste a link to a TikTok, Instagram or YouTube video.";
  let url: URL;
  try {
    url = new URL(/^https?:\/\//iu.test(value) ? value : `https://${value}`);
  } catch {
    return "That is not a link. Copy the video's link from TikTok, Instagram or YouTube and paste it here.";
  }
  const host = url.hostname.toLowerCase();
  if (!HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`))) {
    return "Use a link from TikTok, Instagram or YouTube.";
  }
  if (url.pathname === "/" || url.pathname === "") return "That link goes to the home page. Open the video, copy its link, and paste it here.";
  return null;
}
