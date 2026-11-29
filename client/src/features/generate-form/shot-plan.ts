/** One planned cut of a short clip, as our AI planned it and the server made sound (server/internal/scenes). */
export interface PlannedShot {
  readonly seconds: number;
  readonly beat: string;
  readonly framing: string;
  readonly action: string;
  /** The words spoken during this cut, exactly; empty when silent. */
  readonly says: string;
}

/** The parts of the form a shot plan is checked against and written from. */
export interface ShotPlanSource {
  readonly shots: readonly PlannedShot[] | null;
  readonly continuity: string;
  readonly seconds: number;
  readonly scenes: string;
  readonly dialogue: string;
  readonly cta: string;
  readonly visualStyle: string;
  readonly environment: string;
  readonly language: string;
  readonly product: string;
}

const words = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/\s+/u)
    .map((word) => word.replace(/^[.,!?;:"']+|[.,!?;:"']+$/gu, ""))
    .filter(Boolean);

const sameWords = (a: string, b: string): boolean => {
  const left = words(a);
  const right = words(b);
  return left.length === right.length && left.every((word, i) => word === right[i]);
};

const lines = (scenes: string): string[] =>
  scenes
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/**
 * The planned cuts, while they still describe exactly what the form says: the
 * same scene lines, the same words and the same length. Once the person edits
 * the scenes or the words themselves, the plan no longer matches and the clip
 * is made as one shot from the whole brief, as it always was.
 */
export function usableShots(values: ShotPlanSource): readonly PlannedShot[] | null {
  const { shots } = values;
  if (!shots || shots.length < 2) return null;
  const actions = lines(values.scenes);
  if (actions.length !== shots.length || shots.some((shot, i) => shot.action.trim() !== actions[i])) return null;
  if (!sameWords(shots.map((shot) => shot.says).join(" "), values.dialogue)) return null;
  if (shots.reduce((sum, shot) => sum + shot.seconds, 0) !== values.seconds) return null;
  return shots;
}

/**
 * What the video model is told for each cut. Every cut repeats what stays the
 * same (the person, the clothes, the place, the light) so the clip looks like
 * one real shoot, then says what this cut shows and what is said in it. The
 * call to action is spoken in the last cut.
 */
export function shotBriefs(values: ShotPlanSource, shots: readonly PlannedShot[]): { prompt: string; seconds: number }[] {
  const shared = [
    values.continuity.trim() !== "" ? `Same in every shot: ${values.continuity.trim()}` : "",
    values.visualStyle,
    values.environment.trim() !== "" ? `Setting: ${values.environment.trim()}` : "",
    values.product.trim() !== "" ? `Featuring: ${values.product.trim()}` : "",
    values.language.trim() !== "" ? `In ${values.language.trim()}` : "",
  ].filter((part) => part.trim() !== "");
  return shots.map((shot, i) => {
    const last = i === shots.length - 1;
    const says = [shot.says.trim(), last ? values.cta.trim() : ""].filter(Boolean).join(" ");
    const prompt = [...shared, `Shot ${i + 1} of ${shots.length}, ${shot.framing}: ${shot.action.trim()}`, says !== "" ? `Says: ${says}` : ""]
      .filter((part) => part.trim() !== "")
      .join("\n");
    return { prompt, seconds: shot.seconds };
  });
}
