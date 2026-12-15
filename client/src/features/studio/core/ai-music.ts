/** The longest and shortest music kie.ai can make, in seconds. */
export const MIN_MUSIC_SECONDS = 10;
export const MAX_MUSIC_SECONDS = 360;
/** Music made before any clip is on the timeline. */
export const DEFAULT_MUSIC_SECONDS = 30;
export const MAX_MUSIC_WORDS = 400;

/** Ready-made moods; each is the description kie.ai is sent. */
export const MUSIC_MOODS = [
  { id: "upbeat", label: "Upbeat", style: "upbeat, happy, energetic pop, bright synths and claps, social media background" },
  { id: "calm", label: "Calm", style: "calm, soft piano and warm pads, relaxing, gentle background" },
  { id: "cinematic", label: "Cinematic", style: "cinematic, inspiring orchestral build, strings and drums, uplifting" },
  { id: "corporate", label: "Corporate", style: "clean corporate, positive acoustic guitar and light percussion, modern" },
  { id: "hiphop", label: "Hip-hop", style: "chill hip-hop beat, lo-fi drums and bass, laid back" },
  { id: "afrobeats", label: "Afrobeats", style: "afrobeats, groovy percussion, warm bass, feel-good dance rhythm" },
] as const;

export type MusicMood = (typeof MUSIC_MOODS)[number]["id"];

/** Music as long as the video, within what kie.ai can make. */
export function musicSeconds(videoSeconds: number): number {
  if (!Number.isFinite(videoSeconds) || videoSeconds <= 0) return DEFAULT_MUSIC_SECONDS;
  return Math.min(MAX_MUSIC_SECONDS, Math.max(MIN_MUSIC_SECONDS, Math.ceil(videoSeconds)));
}

/** What kie.ai is asked for: the person's own words when given, else the mood's. */
export function musicStyle(mood: MusicMood, words: string): string {
  const own = words.replace(/\s+/g, " ").trim().slice(0, MAX_MUSIC_WORDS);
  if (own) return own;
  return MUSIC_MOODS.find((m) => m.id === mood)?.style ?? MUSIC_MOODS[0].style;
}

/** The name a made track is saved under in "Your music". */
export function musicLabel(mood: MusicMood, words: string, track: number): string {
  const own = words.replace(/\s+/g, " ").trim();
  const name = own ? own.slice(0, 40) : (MUSIC_MOODS.find((m) => m.id === mood)?.label ?? "Music");
  return `AI music: ${name} ${track + 1}`.slice(0, 60);
}
