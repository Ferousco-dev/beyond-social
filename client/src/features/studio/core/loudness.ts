import { type Item, type Project } from "./types.ts";
import { musicIds, speaks } from "./voices.ts";

type Media = Extract<Item, { kind: "video" | "audio" }>;

/** How loud speech should come out, as an average level where 1 is the loudest a file can hold. */
export const TARGET_LEVEL = 0.1;
/** Quieter than this is a pause between words, not speech, so it is left out of the average. */
export const QUIET_LEVEL = 0.003;
/** A voice is turned up or down by at most this much, so a bad reading can never blast or bury it. */
export const MOST_BOOST = 4;
export const LEAST_BOOST = 0.25;
/** Less speech than this is too little to judge, and the sound is left as it is. */
const LEAST_HEARD_SECONDS = 0.5;
const BLOCK_SECONDS = 0.05;

/** What has been heard of one sound so far: the energy of its spoken stretches and how long they ran. */
export interface Heard {
  readonly energy: number;
  readonly samples: number;
  readonly rate: number;
}

export const nothingHeard = (rate: number): Heard => ({ energy: 0, samples: 0, rate });

/** Listens to one more piece of a sound, a short block at a time, counting only the blocks loud enough to be speech. */
export function listen(heard: Heard, samples: Float32Array): Heard {
  const block = Math.max(1, Math.round(heard.rate * BLOCK_SECONDS));
  let { energy, samples: count } = heard;
  for (let from = 0; from < samples.length; from += block) {
    const to = Math.min(samples.length, from + block);
    let sum = 0;
    for (let index = from; index < to; index += 1) sum += samples[index]! * samples[index]!;
    if (Math.sqrt(sum / (to - from)) < QUIET_LEVEL) continue;
    energy += sum;
    count += to - from;
  }
  return { energy, samples: count, rate: heard.rate };
}

/** The average level of what was heard, or null when there was too little to judge. */
export function levelOf(heard: Heard): number | null {
  if (heard.samples < heard.rate * LEAST_HEARD_SECONDS) return null;
  return Math.sqrt(heard.energy / heard.samples);
}

/** How much to turn a sound up or down so it comes out at the target level. A sound that could not be judged is left alone. */
export function boostFor(level: number | null): number {
  if (level === null || level <= 0) return 1;
  return Math.max(LEAST_BOOST, Math.min(MOST_BOOST, TARGET_LEVEL / level));
}

const mediaOf = (project: Project): Media[] => project.tracks.flatMap((track) => track.items.filter((item): item is Media => item.kind === "video" || item.kind === "audio"));

/** The sounds worth measuring: every clip or sound someone talks in that is not muted. */
export function speakers(project: Project): Media[] {
  return mediaOf(project).filter((item) => item.volume > 0 && !musicIds(project).has(item.id) && speaks(project, item));
}

/**
 * How much each sound is turned up or down in the export, by item id. Every
 * voice is brought to the same level, so one part is never louder than the
 * next. Music moves with the voices, so the balance the person set between
 * them is kept. Other sounds, such as the room in a clip, are left alone:
 * turning a quiet room up to the level of speech would only add hiss.
 */
export function boosts(project: Project, levels: ReadonlyMap<string, number | null>): ReadonlyMap<string, number> {
  const result = new Map<string, number>();
  let weighted = 0;
  let seconds = 0;
  for (const item of speakers(project)) {
    const boost = boostFor(levels.get(item.id) ?? null);
    result.set(item.id, boost);
    weighted += boost * item.duration;
    seconds += item.duration;
  }
  const together = seconds > 0 ? weighted / seconds : 1;
  for (const id of musicIds(project)) result.set(id, together);
  return result;
}

/** Above this a peak is eased down instead of being cut off flat. */
export const LIMIT_KNEE = 0.8;

/**
 * Eases peaks under full volume, in place. Sounds added together can go past
 * what a file can hold, and a peak cut off flat is heard as a crackle. Each
 * sample is judged alone, so it works the same wherever the mix is cut into pieces.
 */
export function softLimit(samples: Float32Array): void {
  const room = 1 - LIMIT_KNEE;
  for (let index = 0; index < samples.length; index += 1) {
    const size = Math.abs(samples[index]!);
    if (size <= LIMIT_KNEE) continue;
    samples[index] = Math.sign(samples[index]!) * (LIMIT_KNEE + room * Math.tanh((size - LIMIT_KNEE) / room));
  }
}
