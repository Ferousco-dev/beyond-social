const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** The privacy-friendly YouTube player for one Short, or null for an id that is not one. */
export function youTubeEmbedUrl(videoId: string): string | null {
  return VIDEO_ID.test(videoId) ? `https://www.youtube-nocookie.com/embed/${videoId}` : null;
}
