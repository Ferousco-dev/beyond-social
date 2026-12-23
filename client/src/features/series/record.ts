import { addEpisode, createSeries } from "./actions";
import { episodePlan } from "./series-view";

/**
 * After a video has started: records it as its series' next episode, or starts
 * the new series it named. It never throws and never holds the video up; a
 * video whose episode could not be recorded is still made.
 */
export async function recordEpisode(values: Parameters<typeof episodePlan>[0], key: string): Promise<void> {
  try {
    const plan = episodePlan(values);
    if (plan.kind === "none") return;
    if (plan.kind === "next") {
      await addEpisode(plan.seriesId, key, plan.note);
      return;
    }
    const made = await createSeries(plan.name, plan.look, plan.aspectRatio);
    if (made) await addEpisode(made.id, key, plan.note);
  } catch {
    return;
  }
}
