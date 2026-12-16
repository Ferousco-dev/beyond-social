/** The server's longest voiceover, in characters. */
export const MAX_VOICE_CHARS = 5000;

/** Characters as the server counts them: letters, not bytes, so accents and emoji count once. */
export function voiceChars(text: string): number {
  return [...text.trim()].length;
}

/** How many priced units a voiceover is: one for every 1,000 characters started, as the server charges. */
export function voiceUnits(text: string): number {
  return Math.max(1, Math.ceil(voiceChars(text) / 1000));
}

/** A short name for a voiceover in the file list: its first few words. */
export function voiceLabel(text: string): string {
  const words = text.trim().split(/\s+/u).filter(Boolean);
  const start = words.slice(0, 6).join(" ");
  return `Voiceover: ${start}${words.length > 6 ? "…" : ""}`.slice(0, 120);
}
