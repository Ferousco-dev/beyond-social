/**
 * The most a long video's parts can cost when any of them may be spoken. Each
 * spoken part pays for its voice (at most 400 characters, one voice unit) and
 * then either a plain clip or a lip-synced one, whichever is dearer. The real
 * charge is never above this.
 */
export function mostPartsCost(scenes: readonly number[], seconds: readonly number[], talkSecond: number, voice: number): number {
  return scenes.reduce((sum, scene, index) => sum + voice + Math.max(scene, talkSecond * (seconds[index] ?? 0)), 0);
}
