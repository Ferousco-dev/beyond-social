interface PartToMake {
  readonly key: string;
  readonly seconds: number;
  readonly state: string;
  readonly mediaId?: string;
  readonly talk?: boolean;
  readonly spoken?: boolean;
}

/** Seconds of a video still to be made: filmed clips, and photos lip-synced to a voice. The part being started now is left out by its key. */
export function secondsLeft(parts: readonly PartToMake[], startingKey?: string): { clipSeconds: number; talkSeconds: number } {
  const left = parts.filter((part) => part.state === "pending" && part.mediaId === undefined && part.key !== startingKey);
  const sum = (wanted: readonly PartToMake[]): number => wanted.reduce((total, part) => total + part.seconds, 0);
  const synced = (part: PartToMake): boolean => part.talk === true && part.spoken !== true;
  return { clipSeconds: sum(left.filter((part) => !synced(part))), talkSeconds: sum(left.filter(synced)) };
}
