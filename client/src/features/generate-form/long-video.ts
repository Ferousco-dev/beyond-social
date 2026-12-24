import { MAX_LENGTH, MAX_VIDEO_SECONDS } from "./pacing.ts";

/** One clip of a long video: what it shows and how long it runs. */
export interface LongPart {
  readonly prompt: string;
  readonly seconds: number;
}

/** The shortest clip the generator is asked for. */
const MIN_PART_SECONDS = 5;
/** The generator accepts up to 2500 characters for one clip; leave room for its own additions. */
const MAX_PART_RUNES = 2300;

/** How many clips a video of this length needs, each at most 15 seconds. */
export function partCount(totalSeconds: number): number {
  const total = Math.min(Math.max(Math.round(totalSeconds), MIN_PART_SECONDS), MAX_VIDEO_SECONDS);
  return Math.ceil(total / MAX_LENGTH);
}

/**
 * The length of each clip: as even as whole seconds allow, adding up to the
 * total. With several pictures there is a clip for each, as long as every
 * clip still gets its 5 seconds.
 */
export function partSeconds(totalSeconds: number, pictures = 1): number[] {
  const total = Math.min(Math.max(Math.round(totalSeconds), MIN_PART_SECONDS), MAX_VIDEO_SECONDS);
  const count = Math.max(1, Math.min(Math.max(partCount(total), pictures), Math.floor(total / MIN_PART_SECONDS)));
  const base = Math.floor(total / count);
  const extra = total - base * count;
  return Array.from({ length: count }, (_, index) => base + (index < extra ? 1 : 0));
}

function sentences(text: string): string[] {
  return text
    .split(/\n+/u)
    .flatMap((line) => line.match(/[^.!?]+[.!?]*\s*/gu) ?? [line])
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence !== "");
}

function words(text: string): number {
  return text.trim() === "" ? 0 : text.trim().split(/\s+/u).length;
}

/** Deals the sentences out in order, so each clip gets about the same share of the words and none is split mid-sentence. */
export function shareOut(text: string, count: number): string[] {
  const all = sentences(text);
  const chunks: string[][] = Array.from({ length: count }, () => []);
  if (all.length === 0) return chunks.map(() => "");
  const total = all.reduce((sum, sentence) => sum + words(sentence), 0);
  let used = 0;
  let index = 0;
  for (const sentence of all) {
    const target = Math.min(count - 1, Math.floor(((used + words(sentence) / 2) / total) * count));
    index = Math.max(index, target);
    chunks[index]?.push(sentence);
    used += words(sentence);
  }
  return chunks.map((chunk) => chunk.join(" "));
}

function clip(text: string, runes: number): string {
  const chars = Array.from(text);
  return chars.length <= runes ? text : chars.slice(0, runes).join("").trim();
}

/** Where a clip sits in the story, for a video with no script text to share out. */
function beat(index: number, count: number): string {
  if (count === 1) return "the whole video";
  if (index === 0) return "the opening";
  if (index === count - 1) return "the closing";
  return "the middle";
}

/**
 * Cuts one brief into the clips of a long video. `setting` describes the look
 * every clip shares (who, where, style); `story` is the script, shared out in
 * order. Each clip is told its place and to keep the same person and place, so
 * the pieces read as one video when joined.
 */
export function planLongVideo({
  setting,
  story,
  totalSeconds,
  pictures = 1,
  parts,
}: {
  setting: string;
  story: string;
  totalSeconds: number;
  pictures?: number;
  parts?: readonly number[];
}): LongPart[] {
  const seconds = parts ?? partSeconds(totalSeconds, pictures);
  const count = seconds.length;
  const shares = shareOut(story, count);
  return seconds.map((length, index) => {
    const own = shares[index] ?? "";
    const place = partLine(index, count, pictures > 1);
    const lines = [place, setting.trim(), own !== "" ? own : ""].filter((line) => line !== "");
    return { prompt: clip(lines.join("\n"), MAX_PART_RUNES), seconds: length };
  });
}
/** A part planned with its words: what it shows, the words said in it, and whether they are said to the camera. */
export interface PlannedLongPart extends LongPart {
  readonly says: string;
  readonly talk: boolean;
  /** The short cuts the part is filmed as; absent when it is one take. */
  readonly shots?: readonly PartShot[];
}

/** One short cut inside a part: what it shows and how long it runs. */
export interface PartShot {
  readonly prompt: string;
  readonly seconds: number;
}

/** A cut as the planner returns it. */
export interface PlannedCut {
  readonly shows: string;
  readonly seconds: number;
}

/** The shot rules, the same as the server's (server/internal/scenes). */
const MIN_CUT_SECONDS = 2;
const MAX_CUT_SECONDS = 5;
const MAX_CUTS = 5;
const MAX_CUT_CHARS = 500;

/**
 * The cuts a part is filmed as: two to five of them, each two to five seconds
 * and showing something, adding up to the part. Anything else is one take.
 */
export function shotsFor(cuts: readonly PlannedCut[] | undefined, seconds: number, talk: boolean): readonly PartShot[] | undefined {
  if (talk || cuts === undefined || cuts.length < 2 || cuts.length > MAX_CUTS) return undefined;
  const shots = cuts.map((cut) => ({ prompt: clip(cut.shows.trim(), MAX_CUT_CHARS), seconds: cut.seconds }));
  const sound = shots.every((shot) => shot.prompt !== "" && Number.isInteger(shot.seconds) && shot.seconds >= MIN_CUT_SECONDS && shot.seconds <= MAX_CUT_SECONDS);
  return sound && shots.reduce((sum, shot) => sum + shot.seconds, 0) === seconds ? shots : undefined;
}

/**
 * Turns a planned long video into its parts. The words are kept apart from
 * the prompt: a silent clip must not try to speak them, and a talking part
 * speaks them from a recording.
 */
export function partsFromPlan(setting: string, planned: readonly { shows: string; says: string; talk: boolean; cuts?: readonly PlannedCut[] }[], seconds: readonly number[], ownPictures = false): PlannedLongPart[] {
  const count = seconds.length;
  return seconds.map((length, index) => {
    const part = planned[index];
    const place = partLine(index, count, ownPictures);
    const lines = [place, setting.trim(), part?.shows.trim() ?? ""].filter((line) => line !== "");
    const talk = part?.talk === true;
    const shots = shotsFor(part?.cuts, length, talk);
    return { prompt: clip(lines.join("\n"), MAX_PART_RUNES), seconds: length, says: part?.says.trim() ?? "", talk, ...(shots ? { shots } : {}) };
  });
}

/**
 * What a spoken part is filmed from: what it shows, then its words word for
 * word. The same line the server writes (longvideo.SpokenPrompt), so a part
 * the browser starts and one the server starts are the same request.
 */
export function spokenPrompt(prompt: string, says: string): string {
  return `${prompt.trim()}\nSays: ${says.trim().split(/\s+/).join(" ")}`;
}

/** How a planned part's words are made: none, or said by the person in the clip itself, voice and lips in one take. */
export function wordsOf(part: { readonly says?: string }): { says?: string; talk?: boolean; spoken?: boolean } {
  if (part.says === undefined) return {};
  const says = part.says.trim().slice(0, 400);
  return says === "" ? { says: "", talk: false } : { says, talk: true, spoken: true };
}

/** The shortest video that gives every picture its own clip. */
export function shortestForPictures(pictures: number): number {
  return Math.max(1, pictures) * MIN_PART_SECONDS;
}

/** Which picture each clip starts from: in order, each picture getting an even share of the clips. */
export function pictureFor(index: number, parts: number, pictures: readonly string[]): string | undefined {
  if (pictures.length === 0 || parts <= 0) return undefined;
  return pictures[Math.min(pictures.length - 1, Math.floor((index * pictures.length) / parts))];
}

/**
 * What a clip is told about its place in the video. Clips that share one start
 * keep the same person and place; clips that each start from their own picture
 * show what is in that picture, the way a walk through a house moves room to room.
 */
function partLine(index: number, count: number, ownPictures: boolean): string {
  const where = `Part ${index + 1} of ${count} of one continuous video: ${beat(index, count)}.`;
  return ownPictures
    ? `${where} Start from this part's own picture and move through what it shows. Keep the same light, colour and camera style as the other parts.`
    : `${where} Keep the same person, clothes, place and light as the other parts.`;
}

/** One shot of the video, in order: a picture that starts an AI clip, or the person's own footage with its length. */
export interface Shot {
  readonly mediaId: string;
  readonly footageSeconds?: number;
  /** A picture of the person, who can talk over the footage instead of opening the video in a clip of their own. */
  readonly person?: boolean;
  /** More pictures of the same room, followed in the same clip. */
  readonly also?: readonly string[];
}

/** A part of the planned video: its length, the picture it starts from, or the footage it plays. */
export interface ShotPart {
  readonly seconds: number;
  readonly mediaId?: string;
  readonly footage: boolean;
  /** The whole footage length, so the clip can be stretched in the editor. */
  readonly sourceSeconds?: number;
  /** Where in the footage this piece starts, in seconds. */
  readonly trimIn?: number;
}

/** Footage shorter than this cannot fill a part. */
export const MIN_FOOTAGE_SECONDS = 3;



/** Whether a shot is a picture, which starts an AI clip. */
function isPicture(shot: Shot): boolean {
  return shot.footageSeconds === undefined;
}

/** Whether a shot is the person's own footage, long enough to use. */
export function isFootage(shot: Shot): boolean {
  return shot.footageSeconds !== undefined && shot.footageSeconds >= MIN_FOOTAGE_SECONDS;
}

/** How much of a piece of footage plays: all of it, up to the longest video. */
export function footageSeconds(shot: Shot): number {
  return Math.min(MAX_VIDEO_SECONDS, Math.floor(shot.footageSeconds ?? 0));
}

/** Footage cut into parts of at most 15 seconds, as even as whole seconds allow, each with where it starts. */
export function footagePieces(seconds: number): { seconds: number; trimIn: number }[] {
  const lengths = seconds <= 15 ? [seconds] : partSeconds(seconds);
  let trimIn = 0;
  return lengths.map((length) => {
    const piece = { seconds: length, trimIn };
    trimIn += length;
    return piece;
  });
}

/** The shortest video that plays every footage and gives every picture its own clip; with no pictures, one AI clip closes it. */
export function shortestForShots(shots: readonly Shot[]): number {
  const footage = shots.filter(isFootage).reduce((sum, shot) => sum + footageSeconds(shot), 0);
  const pictures = shots.filter(isPicture).length;
  return footage + Math.max(1, pictures) * MIN_PART_SECONDS;
}

/**
 * The parts of the video, in the order of the shots. Footage plays as it is,
 * all of it, in pieces of up to 15 seconds; footage under 3 seconds is left out. The rest of the length is shared by the pictures, a clip
 * of at least 5 seconds each. Without pictures the AI time comes last.
 */
export function planShots(totalSeconds: number, shots: readonly Shot[]): ShotPart[] {
  const footage = shots.filter(isFootage);
  const pictures = shots.filter(isPicture).map((shot) => shot.mediaId);
  const footageTotal = footage.reduce((sum, shot) => sum + footageSeconds(shot), 0);
  const aiTotal = Math.max(Math.round(totalSeconds) - footageTotal, Math.max(1, pictures.length) * MIN_PART_SECONDS);
  const ai = partSeconds(aiTotal, Math.max(1, pictures.length)).map((seconds, index, all) => {
    const mediaId = pictureFor(index, all.length, pictures);
    return mediaId === undefined ? { seconds, footage: false } : { seconds, mediaId, footage: false };
  });
  const parts: ShotPart[] = [];
  const placed = new Set<number>();
  for (const shot of shots) {
    if (isFootage(shot)) {
      for (const piece of footagePieces(footageSeconds(shot))) {
        parts.push({ seconds: piece.seconds, mediaId: shot.mediaId, footage: true, sourceSeconds: shot.footageSeconds ?? 0, trimIn: piece.trimIn });
      }
      continue;
    }
    if (!isPicture(shot)) continue;
    ai.forEach((part, index) => {
      if (part.mediaId === shot.mediaId && !placed.has(index)) {
        placed.add(index);
        parts.push(part);
      }
    });
  }
  ai.forEach((part, index) => {
    if (!placed.has(index)) parts.push(part);
  });
  return parts;
}
