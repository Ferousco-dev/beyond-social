/** Where something is in the picture, 0 to 1 across and down. */
export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly visibility?: number;
}

/** A person's movement as the server draws it: one flat list of x, y pairs a reading, or an empty one when nobody is seen. */
export interface Track {
  readonly width: number;
  readonly height: number;
  readonly fps: number;
  readonly frames: readonly (readonly number[])[];
}

/** Readings a second. The server draws the frames between them. */
export const READINGS = 12;
/** The longest reference that is read. */
export const MAX_READ_SECONDS = 180;

/** Nose, ears, shoulders, elbows, wrists, hips, knees and ankles in the body model's list. The rest of the face is never kept. */
const BODY = [0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28] as const;
const HAND = 21;
const LEFT_WRIST = 7;
const RIGHT_WRIST = 8;
export const NUMBERS = 2 * (BODY.length + 2 * HAND);

const SCALE = 1000;
const MISSING = -1;
const SURE = 0.5;
/** A hand further than this from both wrists belongs to someone else. */
const NEAR_WRIST = 0.2;
/** A point that travels further than this between readings means the video was cut. */
const JUMP = 180;
const LONGEST_GAP = 3;
/** How far a nose is above the shoulders, at least. The model imagines small or lying bodies in empty rooms; real people in a video measured twice this. */
const SMALLEST_HEAD = 0.06;
/** Someone seen for fewer readings in a row than this was imagined too. */
const SHORTEST_STAY = 6;

const placed = (value: number): number => (value >= 0 && value <= 1 ? Math.round(value * SCALE) : MISSING);

function pair(spot: Spot | undefined): readonly [number, number] {
  if (!spot) return [MISSING, MISSING];
  const [x, y] = [placed(spot.x), placed(spot.y)];
  return x === MISSING || y === MISSING ? [MISSING, MISSING] : [x, y];
}

/** Whether a found body is a person standing or sitting there. */
export function isPerson(body: readonly Spot[] | undefined): body is readonly Spot[] {
  const [nose, left, right] = [body?.[0], body?.[11], body?.[12]];
  if (!nose || !left || !right || [nose, left, right].some((spot) => (spot.visibility ?? 1) < SURE)) return false;
  return (left.y + right.y) / 2 - nose.y >= SMALLEST_HEAD;
}

/** One reading: the body, then each hand on the wrist it is nearest to. */
export function reading(body: readonly Spot[] | undefined, hands: readonly (readonly Spot[])[]): number[] {
  if (!isPerson(body)) return [];
  const joints = BODY.map((index) => body[index]).map((spot) => (spot && (spot.visibility ?? 1) >= SURE ? spot : undefined));
  const sides: (readonly Spot[] | undefined)[] = [undefined, undefined];
  const wrists = [joints[LEFT_WRIST], joints[RIGHT_WRIST]];
  const choices = hands
    .flatMap((hand) => wrists.map((wrist, side) => ({ hand, side, away: wrist && hand[0] ? Math.hypot(wrist.x - hand[0].x, wrist.y - hand[0].y) : Infinity })))
    .filter(({ away }) => away < NEAR_WRIST)
    .sort((a, b) => a.away - b.away);
  for (const { hand, side } of choices) if (!sides[side] && !sides.includes(hand)) sides[side] = hand;
  return [...joints, ...sides.flatMap((hand) => Array.from({ length: HAND }, (_, index) => hand?.[index]))].flatMap(pair);
}

type Point = readonly [number, number] | null;

const pointOf = (frame: readonly number[] | undefined, at: number): Point => {
  const [x, y] = [frame?.[at] ?? MISSING, frame?.[at + 1] ?? MISSING];
  return x === MISSING || y === MISSING ? null : [x, y];
};
const close = (a: Point, b: Point): boolean => a !== null && b !== null && Math.hypot(a[0] - b[0], a[1] - b[1]) < JUMP;

/** Carries a point over a moment it could not be seen, such as a hand passing behind the other. */
function fillGaps(frames: readonly (readonly number[])[]): number[][] {
  const out = frames.map((frame) => [...frame]);
  for (let at = 0; at < NUMBERS; at += 2) {
    let last = -1;
    for (let i = 0; i < out.length; i += 1) {
      const here = pointOf(out[i], at);
      if (!here) continue;
      const before = pointOf(out[last], at);
      const gap = i - last;
      if (before && gap > 1 && gap <= LONGEST_GAP + 1 && close(before, here)) {
        for (let k = 1; k < gap; k += 1) {
          const frame = out[last + k];
          if (!frame || frame.length === 0) continue;
          frame[at] = Math.round(before[0] + ((here[0] - before[0]) * k) / gap);
          frame[at + 1] = Math.round(before[1] + ((here[1] - before[1]) * k) / gap);
        }
      }
      last = i;
    }
  }
  return out;
}

/** Leaves out anyone who is only there for a flash. */
function stayed(frames: readonly (readonly number[])[]): (readonly number[])[] {
  const out = [...frames];
  let began = 0;
  for (let i = 0; i <= frames.length; i += 1) {
    if (frames[i]?.length) continue;
    if (i - began < SHORTEST_STAY) out.fill([], began, i);
    began = i + 1;
  }
  return out;
}

/** Takes the shake out of the readings without smearing across a cut. */
export function steady(frames: readonly (readonly number[])[]): number[][] {
  const filled = fillGaps(stayed(frames));
  return filled.map((frame, i) =>
    frame.map((value, index) => {
      const at = index - (index % 2);
      const here = pointOf(frame, at);
      if (!here) return MISSING;
      const around = [pointOf(filled[i - 1], at), pointOf(filled[i + 1], at)].filter((near) => close(near, here));
      const sum = around.reduce((total, near) => total + (near?.[index % 2] ?? 0), value * 2);
      return Math.round(sum / (2 + around.length));
    }),
  );
}
