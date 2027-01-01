/** Songs that come with the app. Every one is public domain (CC0), so nobody has to pay or give credit. Sources are in client/public/music/CREDITS.md. */
export interface ReadySong {
  readonly file: string;
  readonly name: string;
  readonly mood: string;
}

export const READY_MUSIC: readonly ReadySong[] = [
  { file: "lovely-piano.mp3", name: "Lovely piano", mood: "Warm" },
  { file: "just-like-that.mp3", name: "Just like that", mood: "Modern" },
  { file: "happy-ukulele.mp3", name: "Happy ukulele", mood: "Cheerful" },
  { file: "shining-stars.mp3", name: "Shining stars", mood: "Calm" },
  { file: "isolation-waltz.mp3", name: "Slow waltz", mood: "Elegant" },
  { file: "steady-beat.mp3", name: "Steady beat", mood: "Chill" },
];

/** Where a ready-made song is served from. It is an ordinary address, so it plays and exports like any other sound. */
export const songSrc = (song: ReadySong): string => `/music/${song.file}`;
