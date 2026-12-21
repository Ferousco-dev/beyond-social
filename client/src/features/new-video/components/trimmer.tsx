"use client";

import { MIN_PART_SECONDS, clock, type Part } from "../reference-choice";

/** Two handles on one bar: drag them to choose the part of the video to use. */
export function Trimmer({
  max,
  part,
  onChange,
}: {
  max: number;
  part: Part;
  onChange: (part: Part, moved: "start" | "end") => void;
}) {
  const share = (seconds: number): string => `${(seconds / max) * 100}%`;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium text-ink">Part to use</span>
        <span className="tabular-nums text-ink-soft">
          {clock(part.start)} to {clock(part.end)}
        </span>
      </div>
      <div className="bs-trim relative h-7">
        <span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-cloud" />
        <span
          className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-primary"
          style={{ left: share(part.start), width: share(part.end - part.start) }}
        />
        <input
          type="range"
          aria-label="Start of the part"
          min={0}
          max={max}
          step={0.1}
          value={part.start}
          onChange={(event) => onChange({ start: Math.min(Number(event.target.value), part.end - MIN_PART_SECONDS), end: part.end }, "start")}
          className="bs-trim-input"
        />
        <input
          type="range"
          aria-label="End of the part"
          min={0}
          max={max}
          step={0.1}
          value={part.end}
          onChange={(event) => onChange({ start: part.start, end: Math.max(Number(event.target.value), part.start + MIN_PART_SECONDS) }, "end")}
          className="bs-trim-input"
        />
      </div>
    </div>
  );
}
