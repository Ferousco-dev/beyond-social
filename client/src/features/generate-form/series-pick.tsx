"use client";

import { useState } from "react";

import { Chip } from "@/components/ui/choice-chips";
import { chosenSeries, pickSeries, seriesLabel } from "@/features/series/series-view";
import { MAX_SERIES_NAME, type Series } from "@/features/series/types";

import type { GenerateFormValues } from "./types";

/**
 * Makes this video an episode: of a series the person already has, which
 * brings its cast and story, or the first of a new one they name here.
 */
export function SeriesPick({
  series,
  values,
  onChange,
}: {
  series: readonly Series[];
  values: Pick<GenerateFormValues, "seriesId" | "seriesName">;
  onChange: (patch: Partial<GenerateFormValues>) => void;
}) {
  const chosen = chosenSeries(series, values.seriesId);
  const [open, setOpen] = useState(false);
  const naming = chosen === null && (open || values.seriesName !== "");
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Series">
        {series.map((one) => (
          <Chip key={one.id} small selected={chosen?.id === one.id} onClick={() => {
              setOpen(false);
              onChange(chosen?.id === one.id ? { seriesId: "" } : pickSeries(one));
            }}>
            {seriesLabel(one)}
          </Chip>
        ))}
        <Chip small selected={naming} onClick={() => {
            setOpen(!naming);
            onChange({ seriesId: "", seriesName: "" });
          }}>
          New series
        </Chip>
      </div>
      {naming ? (
        <input
          value={values.seriesName}
          onChange={(event) => onChange({ seriesName: event.target.value })}
          maxLength={MAX_SERIES_NAME}
          placeholder="Series name"
          aria-label="Series name"
          autoFocus
          className="w-full rounded-xl border border-hairline bg-paper px-3 py-2.5 text-sm text-ink placeholder:text-ink-soft/70 focus:border-ink/30 focus:outline-none focus:ring-4 focus:ring-ink/5"
        />
      ) : null}
    </div>
  );
}
