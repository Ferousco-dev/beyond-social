"use client";

import { useState } from "react";

import { useInterval } from "@/lib/hooks/use-timers";

import { easedPercent, elapsedSeconds, timeLeft } from "@/lib/time-left";
import { cn } from "@/lib/utils";

/** A determinate progress bar, announced to assistive technology. */
export function ProgressBar({ value, label, className }: { value: number; label: string; className?: string }) {
  const clamped = Math.min(100, Math.max(0, Math.round(value)));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-cloud", className)}
    >
      <span
        className="block h-full rounded-full bg-primary transition-[width] duration-700 ease-out motion-reduce:transition-none"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

/**
 * Progress worth showing while a provider renders. Providers often report
 * nothing between "started" and "done", so while running the value eases
 * toward a ceiling over the typical render time; it never claims to finish
 * before the real job does, and real progress always wins when it is higher.
 * Pass the job's saved start time so a reload carries on, not starts over.
 */
export function useEstimatedProgress(reported: number, running: boolean, typicalSeconds = 150, startedAt?: number, emailed = false, timed = false): { value: number; estimated: boolean; left: string } {
  const [openedAt] = useState(() => Date.now());
  const [now, setNow] = useState(openedAt);

  useInterval(() => setNow(Date.now()), running ? 1_000 : null);

  if (!running) return { value: reported, estimated: false, left: "" };
  const elapsed = elapsedSeconds({ startedAt, openedAt, now });
  const eased = easedPercent(elapsed, typicalSeconds);
  const left = timeLeft({ elapsedSeconds: elapsed, typicalSeconds, reported, emailed, timed });
  return eased > reported ? { value: eased, estimated: true, left } : { value: reported, estimated: false, left };
}
