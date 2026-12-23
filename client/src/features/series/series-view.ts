import { MAX_EPISODE_NOTE, MAX_SERIES_NAME, type Series } from "./types.ts";

/** What a series is called on its chip: its name and the episode that would be made next. */
export function seriesLabel(series: Series): string {
  return `${series.name} · Ep ${series.episodes + 1}`;
}

/** The series a form has picked, or null when it has none or the series is gone. */
export function chosenSeries(all: readonly Series[], id: string): Series | null {
  return id === "" ? null : (all.find((series) => series.id === id) ?? null);
}

const RATIOS = ["9:16", "16:9", "1:1"] as const;
type Ratio = (typeof RATIOS)[number];

/** What picking a series sets on the form: its cast's look and shape, word for word, so the face stays the same. */
export function pickSeries(series: Series): { seriesId: string; seriesName: string; continuity: string; aspectRatio?: Ratio } {
  const ratio = RATIOS.find((known) => known === series.aspect_ratio);
  return { seriesId: series.id, seriesName: "", continuity: series.look, ...(ratio ? { aspectRatio: ratio } : {}) };
}

/** A new series' name as it is saved: one line, inside the limit. */
export function seriesName(typed: string): string {
  return typed.split(/\s+/).filter(Boolean).join(" ").slice(0, MAX_SERIES_NAME);
}

/** The note an episode leaves for the next one: what the video was about, on one line, cut on a word. */
export function episodeNote(about: { readonly objective: string; readonly idea: string; readonly title: string }): string {
  const text = [about.objective, about.idea, about.title].map((part) => part.split(/\s+/).filter(Boolean).join(" ")).find((part) => part !== "") ?? "";
  if (text.length <= MAX_EPISODE_NOTE) return text;
  const short = text.slice(0, MAX_EPISODE_NOTE);
  const space = short.lastIndexOf(" ");
  return space > MAX_EPISODE_NOTE / 2 ? short.slice(0, space) : short;
}

/** What to record once a video has started: nothing, an episode of a picked series, or a new series and its first episode. */
export type EpisodePlan =
  | { readonly kind: "none" }
  | { readonly kind: "next"; readonly seriesId: string; readonly note: string }
  | { readonly kind: "first"; readonly name: string; readonly look: string; readonly aspectRatio: string; readonly note: string };

export function episodePlan(values: { readonly seriesId: string; readonly seriesName: string; readonly continuity: string; readonly aspectRatio: string; readonly objective: string; readonly idea: string; readonly title: string }): EpisodePlan {
  const note = episodeNote(values);
  if (note === "") return { kind: "none" };
  if (values.seriesId !== "") return { kind: "next", seriesId: values.seriesId, note };
  const name = seriesName(values.seriesName);
  const look = values.continuity.trim().slice(0, 300);
  if (name === "" || look === "") return { kind: "none" };
  return { kind: "first", name, look, aspectRatio: values.aspectRatio, note };
}
