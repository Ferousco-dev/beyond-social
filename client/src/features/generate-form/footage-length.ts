const lengths = new Map<string, number | null>();

/** The length of a saved video already read, in seconds: null when it could not be read, undefined when not read yet. */
export function knownLength(mediaId: string): number | null | undefined {
  return lengths.get(mediaId);
}

/** Reads a saved video's length from its header, once per file; null when it cannot be read within 10 seconds. */
export async function readLength(mediaId: string, url: string): Promise<number | null> {
  const known = lengths.get(mediaId);
  if (known !== undefined) return known;
  const seconds = await new Promise<number | null>((resolve) => {
    const video = document.createElement("video");
    const finish = (value: number | null): void => {
      window.clearTimeout(timer);
      video.removeAttribute("src");
      video.load();
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(null), 10_000);
    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = () => finish(Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null);
    video.onerror = () => finish(null);
    video.src = url;
  });
  lengths.set(mediaId, seconds);
  return seconds;
}
