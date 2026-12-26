import { playsOf, type Copied } from "./copy-reference.ts";

/** The video model makes clips of 4 to 15 seconds, and one video holds 24. */
export const SHORTEST_CLIP = 4;
const LONGEST_CLIP = 15;
const MOST_CLIPS = 24;
/** How long a clip runs when there is no reference to take the cuts from. */
const PACE = 6;
/** Auto never makes a longer video than this. Anyone who wants more picks the length. */
export const LONGEST_AUTO = 60;
const SHORTEST_AUTO = 8;

const sum = (lengths: readonly number[]): number => lengths.reduce((total, length) => total + length, 0);

function evenly(total: number, count: number): number[] {
  const base = Math.floor(total / count);
  return Array.from({ length: count }, (_, index) => base + (index < total - base * count ? 1 : 0));
}

/** How long a video on Auto runs: as long as the reference, or as long as the script needs, with time for every picture. */
export function autoLength(wanted: number, pictures: number): number {
  return Math.round(Math.min(LONGEST_AUTO, Math.max(wanted, SHORTEST_AUTO, pictures * SHORTEST_CLIP)));
}

/**
 * The length of each clip, adding up to exactly the video's length. With a
 * reference the video is cut where the reference is cut, over again when it is
 * much longer than the reference; a cut too soon after
 * the last one for the model to make is passed over. Every picture gets a clip
 * when there is time for it.
 */
export function clipLengths(total: number, pictures: number, copied: Copied | null): number[] {
  const least = Math.max(SHORTEST_CLIP, Math.ceil(total / MOST_CLIPS));
  const most = Math.max(1, Math.floor(total / least));
  const plays = copied ? playsOf(copied, total) : 1;
  const marks = copied && copied.seconds > 0 ? Array.from({ length: plays }, (_, play) => copied.scenes.map((scene) => Math.round(((play + scene.start / copied.seconds) / plays) * total))).flat().sort((a, b) => a - b) : [];
  if (marks.length === 0) return evenly(total, Math.min(most, Math.max(pictures, Math.round(total / PACE), Math.ceil(total / LONGEST_CLIP))));

  const cuts = marks.reduce<number[]>((kept, mark) => (mark - (kept.at(-1) ?? 0) >= least && total - mark >= least ? [...kept, mark] : kept), []);
  const lengths = [...cuts, total].map((end, index) => end - (cuts[index - 1] ?? 0)).flatMap((length) => evenly(length, Math.ceil(length / LONGEST_CLIP)));
  while (lengths.length < pictures) {
    const longest = Math.max(...lengths);
    if (longest < least * 2) break;
    lengths.splice(lengths.indexOf(longest), 1, ...evenly(longest, 2));
  }
  return sum(lengths) === total ? lengths : evenly(total, most);
}
