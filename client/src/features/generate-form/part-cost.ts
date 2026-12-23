/**
 * The most a long video's parts can cost when any of them may be spoken. Each
 * spoken part pays for its voice (at most 400 characters, one voice unit) and
 * then either a plain clip or a lip-synced one, whichever is dearer. The real
 * charge is never above this.
 */
export function mostPartsCost(scenes: readonly number[], seconds: readonly number[], talkSecond: number, voice: number): number {
  return scenes.reduce((sum, scene, index) => sum + voice + Math.max(scene, talkSecond * (seconds[index] ?? 0)), 0);
}

/**
 * The most a tour can cost: the person talking for every second of it, a voice
 * for each talking part, and one watch of each place video so the words follow
 * the rooms. The footage itself is the person's own and costs nothing. Null
 * when a price is not known.
 */
export function tourCost(talkSeconds: readonly number[], videos: number, rates: { readonly talkSecond: number | undefined; readonly voice: number | undefined; readonly watch: number | undefined }): number | null {
  if (rates.talkSecond === undefined || rates.voice === undefined) return null;
  const talking = talkSeconds.reduce((sum, seconds) => sum + seconds * (rates.talkSecond ?? 0) + (rates.voice ?? 0), 0);
  return talking + videos * (rates.watch ?? 0);
}
