import { planShots, shareOut, type Shot } from "../generate-form/long-video.ts";
import { maxWords, type DraftPart } from "../generate-form/review-plan.ts";
import { fitWords, tourOf, tourParts } from "../generate-form/tour.ts";

/** One line of the video as it is checked: the picture or video on screen, the words said over it, and how long it runs. */
export interface CheckLine extends DraftPart {
  readonly mediaId: string;
  /** Where in the person's own video this line starts, in seconds. */
  readonly trimIn?: number;
}

/** A piece of the video before it has words. */
export type Slot = Pick<CheckLine, "mediaId" | "seconds" | "trimIn" | "copyFrom">;

/** The fewest lines a video keeps, so the last one cannot be taken away. */
const MIN_LINES = 1;

/** Every picked photo on a line of its own, even when several share a room's name, so nothing picked goes missing. */
export function eachPicture(shots: readonly Shot[]): Shot[] {
  return shots.flatMap(({ also = [], ...shot }) => [shot, ...also.map((mediaId) => ({ mediaId }))]);
}

/** What plays, in order: the person's own videos whole, or a clip for each picture. */
export function slotsOf(seconds: number, shots: readonly Shot[]): Slot[] {
  const tour = tourOf(shots);
  if (tour) {
    return tourParts(tour)
      .filter((part) => part.footage)
      .map((part) => ({ mediaId: part.mediaId, seconds: part.seconds, trimIn: part.trimIn ?? 0 }));
  }
  return planShots(seconds, shots).flatMap((part) => (part.mediaId === undefined ? [] : [{ mediaId: part.mediaId, seconds: part.seconds }]));
}

interface Planned {
  readonly shows: string;
  readonly says: string;
  readonly talk: boolean;
  readonly cuts?: DraftPart["cuts"];
}

/** The planned words on the pictures they were planned for. */
export function linesFrom(slots: readonly Slot[], planned: readonly Planned[]): CheckLine[] {
  return slots.map((slot, index) => {
    const part = planned[index];
    return { ...slot, shows: part?.shows ?? "", says: part?.says ?? "", talk: part?.talk ?? false, ...(part?.cuts ? { cuts: part.cuts } : {}) };
  });
}

/** The script shared out by hand, for when the planner has no answer. */
export function evenLines(slots: readonly Slot[], script: string, names: readonly string[]): CheckLine[] {
  const shares = shareOut(script, slots.length);
  return slots.map((slot, index) => {
    const share = shares[index]?.trim() ?? "";
    return { ...slot, shows: showing(names[index] ?? ""), says: share === "" ? "" : fitWords(share, slot.seconds), talk: share !== "" };
  });
}

/** How the person's own photo is named to the planner, so it knows they are seen speaking. */
export const TALKING = "talking to the camera";

/** What happens on a line nobody has described yet. The person reads this and can change it. */
function showing(name: string): string {
  if (name.endsWith(TALKING)) return "Talking to the camera.";
  return name.trim() === "" ? "A slow camera move." : `A slow camera move across ${name.trim()}.`;
}

/** Puts another picture on a line. What the clip was told to show belonged to the old picture, so it goes too. */
export function swapPicture(lines: readonly CheckLine[], at: number, picture: { readonly mediaId: string; readonly name: string; readonly person?: boolean }): CheckLine[] {
  const talk = picture.person === true;
  return lines.map((line, index) => (index === at ? { ...(line.copyFrom === undefined ? {} : { copyFrom: line.copyFrom }), seconds: line.seconds, says: line.says, talk, mediaId: picture.mediaId, shows: showing(talk ? TALKING : picture.name) } : line));
}

export function removeLine(lines: readonly CheckLine[], at: number): CheckLine[] {
  return lines.length > MIN_LINES ? lines.filter((_, index) => index !== at) : [...lines];
}

export function totalSeconds(lines: readonly { readonly seconds: number }[]): number {
  return lines.reduce((sum, line) => sum + line.seconds, 0);
}

/** The most words a line has room for, or null when its words fit. */
export function tooLong(line: Pick<CheckLine, "says" | "seconds" | "talk">): number | null {
  const words = line.says.trim() === "" ? 0 : line.says.trim().split(/\s+/u).length;
  const most = maxWords(line.seconds, line.talk);
  return words > most ? most : null;
}

/** The same pictures, in the same order, sharing a new length. */
export function reslot(lines: readonly CheckLine[], seconds: number): Slot[] {
  const pictures = [...new Set(lines.map((line) => line.mediaId))];
  return slotsOf(seconds, pictures.map((mediaId) => ({ mediaId })));
}
