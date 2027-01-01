/** Songs that come with the app. Every one is public domain (CC0), so nobody has to pay or give credit. Sources are in client/public/music/CREDITS.md. */
export interface ReadySong {
  readonly file: string;
  readonly name: string;
  readonly mood: string;
  readonly seconds: number;
}

export const READY_MUSIC: readonly ReadySong[] = [
  { file: "lovely-piano.mp3", name: "Lovely piano", mood: "Warm", seconds: 95.8 },
  { file: "just-like-that.mp3", name: "Just like that", mood: "Modern", seconds: 114.1 },
  { file: "happy-ukulele.mp3", name: "Happy ukulele", mood: "Cheerful", seconds: 123.3 },
  { file: "shining-stars.mp3", name: "Shining stars", mood: "Calm", seconds: 140.1 },
  { file: "isolation-waltz.mp3", name: "Slow waltz", mood: "Elegant", seconds: 149.9 },
  { file: "steady-beat.mp3", name: "Steady beat", mood: "Chill", seconds: 149.9 },
];

/** Where a ready-made song is served from. It is an ordinary address, so it plays and exports like any other sound. */
export const songSrc = (song: ReadySong): string => `/music/${song.file}`;

/** The song someone asked for by name or mood, or null when none is meant. */
export function songNamed(words: string): ReadySong | null {
  const asked = words.trim().toLowerCase();
  return READY_MUSIC.find((song) => song.name.toLowerCase() === asked) ?? READY_MUSIC.find((song) => song.mood.toLowerCase() === asked) ?? null;
}
