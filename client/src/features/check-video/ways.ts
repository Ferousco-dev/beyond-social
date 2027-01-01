import { type CheckLine } from "./lines.ts";

/** The camera and the way they talk, as the person typed them. */
export type Ways = Pick<CheckLine, "camera" | "manner">;

export interface Angle {
  readonly name: string;
  readonly camera: string;
  /** Too far away for someone holding the phone themselves. */
  readonly far?: true;
}

/** Camera angles to start from. Each fills the camera box, where it can still be changed. */
export const PERSON_ANGLES: readonly Angle[] = [
  { name: "Eye level", camera: "Handheld phone at eye level, from the chest up, slight natural sway." },
  { name: "Low angle", camera: "Handheld phone held low, at waist height, looking up at them, slight natural sway." },
  { name: "From above", camera: "Handheld phone held above their eyes, looking down at them, slight natural sway." },
  { name: "Close up", camera: "Handheld phone close to them, face and shoulders filling the picture, slight natural sway." },
  { name: "Full body", camera: "Handheld phone from three metres away, their whole body in view for the whole clip.", far: true },
  { name: "Walking", camera: "Handheld phone moving with them as they walk, keeping the same distance." },
];

export const PLACE_ANGLES: readonly Angle[] = [
  { name: "Eye level", camera: "Handheld phone at eye level, moving slowly forward." },
  { name: "Low angle", camera: "Handheld phone held low, near the floor, looking up a little, moving slowly." },
  { name: "From above", camera: "Handheld phone held high, looking down, moving slowly." },
  { name: "Close up", camera: "Handheld phone close to the details, moving slowly along them." },
  { name: "Side to side", camera: "Handheld phone turning slowly from left to right." },
];

function waysOf({ camera, manner }: Ways): Ways {
  return { ...(camera === undefined ? {} : { camera }), ...(manner === undefined ? {} : { manner }) };
}

/** What one line was told, put on a line. An empty box means ours again. */
export function withWay(line: CheckLine, way: Ways): CheckLine {
  const { camera, manner, ...rest } = { ...line, ...way };
  return { ...rest, ...(camera?.trim() ? { camera } : {}), ...(manner?.trim() ? { manner } : {}) };
}

/** The camera of one line on every line that shows the same kind of thing: the person, or a place. */
export function onEveryLine(lines: readonly CheckLine[], at: number, seen: (line: CheckLine) => boolean): CheckLine[] {
  const from = lines[at];
  if (!from) return [...lines];
  return lines.map((line) => (seen(line) === seen(from) ? withWay(line, { camera: from.camera, manner: from.manner }) : line));
}

/** A rewritten script keeps what the person typed for the camera: line for line, or by picture when its length changed. */
export function keepWays(next: readonly CheckLine[], before: readonly CheckLine[]): CheckLine[] {
  const same = next.length === before.length && next.every((line, index) => line.mediaId === before[index]?.mediaId);
  return next.map((line, index) => {
    const old = same ? before[index] : before.find((each) => each.mediaId === line.mediaId && each.inRoom === line.inRoom);
    return old ? { ...line, ...waysOf(old) } : line;
  });
}

/** The angles a person can be filmed from: nobody films their own whole body at arm's length. */
export function personAngles(selfie: boolean): readonly Angle[] {
  return selfie ? PERSON_ANGLES.filter((angle) => !angle.far) : PERSON_ANGLES;
}

/** Words of their own that put the camera where nobody holding their own phone can be. */
const TOO_FAR = /\b(?:whole|full|entire) body\b|\bhead to toe\b|\b(?:two|three|four|five|\d+) ?(?:m|met(?:re|er)s?)\b/iu;

/** Picking who films keeps each line's own camera, unless it is an angle that person cannot film from. */
export function filmedAnew(lines: readonly CheckLine[], selfie: boolean): CheckLine[] {
  const possible = personAngles(selfie);
  return lines.map((line) => (PERSON_ANGLES.some((angle) => angle.camera === line.camera && !possible.includes(angle)) || (selfie && TOO_FAR.test(line.camera ?? "")) ? withWay(line, { camera: undefined }) : line));
}

/** The words a fit came back with, on the lines as they are now. Whatever was typed or picked while it ran, since `sent`, is kept. */
export function withFitted(now: readonly CheckLine[], fitted: readonly CheckLine[], sent: readonly CheckLine[]): CheckLine[] {
  return now.map((line, index) => {
    const [fit, was] = [fitted[index], sent[index]];
    if (!fit || !was) return line;
    const { says, talk } = line.says === was.says ? fit : line;
    return { ...line, says, talk, shows: line.shows === was.shows ? fit.shows : line.shows };
  });
}
