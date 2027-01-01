"use client";

import { useState, type ReactNode } from "react";

import { type LibraryAsset } from "@/features/asset-library/types";
import { type RATIOS } from "@/features/generate-form/types";
import { takeFocus } from "@/lib/hooks/take-focus";
import { cn } from "@/lib/utils";

import { PickedMedia } from "./picked-media";

export type Shape = (typeof RATIOS)[number];

const SHAPES: readonly { readonly ratio: Shape; readonly name: string; readonly small: string; readonly large: string }[] = [
  { ratio: "9:16", name: "Portrait", small: "h-4 w-[9px]", large: "h-20 w-[45px]" },
  { ratio: "16:9", name: "Landscape", small: "h-[9px] w-4", large: "h-[45px] w-20" },
  { ratio: "1:1", name: "Square", small: "size-[13px]", large: "size-[60px]" },
];

/** The video's shape: a button that opens the three to choose from, each showing the person's own photo cropped to it. */
export function ShapePick({ value, photo, onChange }: { value: Shape; photo: LibraryAsset | undefined; onChange: (shape: Shape) => void }): ReactNode {
  const [open, setOpen] = useState(false);
  const current = SHAPES.find((shape) => shape.ratio === value) ?? SHAPES[0]!;

  return (
    <div
      className="sm:relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        event.preventDefault();
        setOpen(false);
      }}
    >
      <button
        type="button"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={`Video shape: ${current.name}`}
        className={cn("inline-flex h-10 cursor-pointer items-center gap-2 rounded-full px-3.5 text-sm max-sm:px-2 font-medium text-ink transition-colors hover:bg-paper focus-visible:outline-2 focus-visible:outline-primary", open && "bg-paper")}
      >
        <span aria-hidden className="grid size-4 place-items-center">
          <span className={cn("rounded-[3px] border-[1.5px] border-ink-soft", current.small)} />
        </span>
        <span>{current.name}</span>
      </button>
      {open ? (
        <div ref={takeFocus} tabIndex={-1} role="radiogroup" aria-label="Video shape" className="absolute right-0 top-full z-30 mt-5 grid w-80 max-w-[calc(100vw-2rem)] origin-top-right grid-cols-3 gap-1.5 rounded-[28px] border border-hairline bg-paper p-2.5 shadow-card outline-none animate-in fade-in-0 zoom-in-95 motion-reduce:animate-none max-sm:mt-2">
          {SHAPES.map((shape) => {
            const on = shape.ratio === value;
            return (
              <button
                key={shape.ratio}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  onChange(shape.ratio);
                  setOpen(false);
                }}
                className={cn("flex cursor-pointer flex-col items-center gap-2 rounded-[20px] pb-3 pt-3.5 text-sm font-semibold text-ink transition-colors hover:bg-cloud focus-visible:outline-2 focus-visible:outline-primary", on && "bg-cloud")}
              >
                <span aria-hidden className="grid h-20 place-items-center">
                  <span className={cn("relative block overflow-hidden rounded-lg bg-ink/10", on && "outline-2 outline-offset-2 outline-primary", shape.large)}>
                    {photo ? <PickedMedia asset={photo} /> : null}
                  </span>
                </span>
                {shape.name}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
