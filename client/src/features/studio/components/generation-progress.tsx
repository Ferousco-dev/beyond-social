"use client";

import { ProgressBar, useEstimatedProgress } from "@/components/ui/progress-bar";

/** A video render's progress, with the estimate labelled as one. */
export function GenerationProgress({ reported, running, label = "Video generation", typicalSeconds, startedAt, emailed = false }: { reported: number; running: boolean; label?: string; typicalSeconds?: number; startedAt?: number | undefined; emailed?: boolean }) {
  const { value, estimated, left } = useEstimatedProgress(reported, running, typicalSeconds, startedAt, emailed);
  if (!running) return null;
  return (
    <div className="mt-2 max-w-sm">
      <div className="flex items-center gap-3">
        <ProgressBar value={value} label={label} className="flex-1" />
        <span className="shrink-0 text-xs tabular-nums text-ink-soft">
          {estimated ? "about " : ""}
          {Math.round(value)}%
        </span>
      </div>
      <p className="mt-1 text-xs text-ink-soft" role="status">
        {left}
      </p>
    </div>
  );
}
