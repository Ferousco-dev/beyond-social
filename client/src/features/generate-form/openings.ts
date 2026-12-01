import { fits, spokenText } from "./pacing.ts";
import { usableShots, type ShotPlanSource } from "./shot-plan.ts";

/** Another first moment for a planned clip (server/internal/autofill Opening). */
export interface Opening {
  readonly hook: string;
  readonly action: string;
  readonly says: string;
}

export interface OpeningSource extends ShotPlanSource {
  readonly hook: string;
  readonly openings: readonly Opening[];
}

/**
 * Swaps the clip's opening for another: the opening line, the first shot's
 * action and words, and so the scene lines and the spoken words. The rest of
 * the plan and the length stay as they are, and the opening that was in place
 * joins the others so it can be put back. Null when the plan no longer matches
 * the form, because the person changed the scenes or words themselves.
 */
export function withOpening(values: OpeningSource, opening: Opening): Pick<OpeningSource, "hook" | "shots" | "scenes" | "dialogue" | "openings"> | null {
  const shots = usableShots(values);
  const first = shots?.[0];
  if (!shots || !first) return null;
  const next = [{ ...first, action: oneLine(opening.action), says: oneLine(opening.says) }, ...shots.slice(1)];
  const swapped = {
    hook: opening.hook,
    shots: next,
    scenes: next.map((shot) => shot.action).join("\n"),
    dialogue: next.map((shot) => shot.says.trim()).filter(Boolean).join(" "),
    openings: [...values.openings.filter((other) => other !== opening), { hook: values.hook, action: first.action, says: first.says }],
  };
  const after = { ...values, ...swapped };
  return usableShots(after) && fits(spokenText(after), values.seconds) ? swapped : null;
}

const oneLine = (text: string): string => text.replace(/\s+/gu, " ").trim();
