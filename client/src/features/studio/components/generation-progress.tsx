"use client";

import { ProgressBar, useEstimatedProgress } from "@/components/ui/progress-bar";
import { usualClipSeconds } from "@/lib/time-left";

/** A video render's progress, with the estimate labelled as one. */
export function GenerationProgress({ reported, running, label = "Video generation", clips, startedAt, emailed = false }: { reported: number; running: boolean; label?: string; clips?: number | undefined; startedAt?: number | undefined; emailed?: boolean }) {
  const { value, estimated, left } = useEstimatedProgress(reported, running, clips === undefined ? undefined : usualClipSeconds(clips), startedAt, emailed, clips !== undefined);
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
