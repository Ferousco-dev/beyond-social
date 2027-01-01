"use client";

import { useState, type ReactNode } from "react";

import { Clock } from "@/components/icons";
import { takeFocus } from "@/lib/hooks/take-focus";
import { cn } from "@/lib/utils";

import { LENGTH_STOPS, lengthText, LONGEST, stopFor } from "../start-video";
import { WarpBar } from "./warp-bar";

const DOTS = [30, 60, 90, 120, 150] as const;
const THUMB =
  "[&::-webkit-slider-thumb]:size-11 [&::-webkit-slider-thumb]:appearance-none [&::-moz-range-thumb]:size-11 [&::-moz-range-thumb]:border-0";
const GLIDE = "transition-[left,width] duration-150 ease-out motion-reduce:transition-none";

/** The middle of the round handle at a stop, kept inside both ends of the track. */
function place(stop: number, last: number): string {
  return `calc(1.375rem + ${stop / last} * (100% - 2.75rem))`;
}

/** The video's length: a button that opens a slider, for any length up to three minutes, with Auto as its first stop where the length can be chosen for the person. */
export function LengthDial({
  value: picked,
  onChange,
  onAuto,
  onDone,
}: {
  /** Null on Auto. */
  value: number | null;
  onChange: (seconds: number) => void;
  onAuto?: () => void;
  /** The slider has closed on a length. */
  onDone?: () => void;
}): ReactNode {
  const [open, setOpen] = useState(false);
  const auto = picked === null;
  const text = auto ? "Auto" : lengthText(picked);
  const full = picked === LONGEST;
  const before = onAuto ? 1 : 0;
  const last = LENGTH_STOPS.length - 1 + before;
  const stop = auto ? 0 : stopFor(picked) + before;
  const lit = auto || full;

  function slide(to: number): void {
    const seconds = LENGTH_STOPS[to - before];
    if (seconds === undefined) onAuto?.();
    else onChange(seconds);
  }

  function close(): void {
    if (!open) return;
    setOpen(false);
    onDone?.();
  }

  return (
    <div
      className="relative ml-auto"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" && !(event.key === "Enter" && open)) return;
        event.preventDefault();
        close();
      }}
    >
      <button
        type="button"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        aria-label={`Video length: ${text}`}
        className={cn("inline-flex h-10 cursor-pointer items-center gap-2 rounded-full px-3.5 text-sm max-sm:px-2 font-medium text-ink transition-colors hover:bg-paper focus-visible:outline-2 focus-visible:outline-primary", open && "bg-paper")}
      >
        <Clock className="size-4 text-ink-soft" aria-hidden />
        {text}
      </button>
      {open ? (
        <div ref={takeFocus} tabIndex={-1} className="absolute right-0 top-full z-30 mt-5 w-80 max-w-[calc(100vw-2rem)] origin-top-right rounded-[28px] border border-hairline bg-paper p-3 shadow-card outline-none animate-in fade-in-0 zoom-in-95 motion-reduce:animate-none">
          <div className="flex items-baseline justify-between px-2.5 pb-3 pt-1.5 text-[15px]" aria-hidden>
            <span className="text-ink-soft">Length</span>
            <span className={cn("font-semibold text-ink", full && "bs-full-text")}>{text}</span>
          </div>
          <div className={cn("relative h-11 rounded-full", full && "bs-full-track", auto && "bs-auto-track")}>
            <input
              type="range"
              min={0}
              max={last}
              value={stop}
              onChange={(event) => slide(Number(event.target.value))}
              autoFocus
              aria-label="Video length"
              aria-valuetext={text}
              className={cn("absolute inset-0 z-10 m-0 size-full cursor-grab appearance-none opacity-0 active:cursor-grabbing", THUMB)}
            />
            <span aria-hidden className="absolute inset-0 overflow-hidden rounded-full bg-ink/10">
              <span className={cn("absolute inset-y-0 left-0 rounded-full bg-primary", GLIDE)} style={{ width: `calc(${place(stop, last)} + 1.375rem)` }} />
              {lit ? <WarpBar key={text} calm={auto} /> : null}
              {DOTS.map((seconds) => (
                <span key={seconds} className={cn("absolute top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full", lit ? "opacity-0" : seconds < picked ? "bg-white/50" : "bg-ink/25")} style={{ left: place(stopFor(seconds) + before, last) }} />
              ))}
              <span className={cn("absolute top-1 size-9 -translate-x-1/2 rounded-full bg-white shadow-[0_2px_8px_rgb(0_0_0/0.3)]", GLIDE)} style={{ left: place(stop, last) }} />
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
