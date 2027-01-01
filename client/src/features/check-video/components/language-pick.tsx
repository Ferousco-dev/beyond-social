"use client";

import { useState, type ReactNode } from "react";

import { takeFocus } from "@/lib/hooks/take-focus";
import { cn } from "@/lib/utils";

import { LANGUAGES } from "../language";

/** The language spoken in the video. Picking another has the words written again in it. */
export function LanguagePick({ value, onChange }: { value: string; onChange: (language: string) => void }): ReactNode {
  const [open, setOpen] = useState(false);
  const all: readonly string[] = (LANGUAGES as readonly string[]).includes(value) ? LANGUAGES : [value, ...LANGUAGES];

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
        aria-label={`Spoken language: ${value}`}
        className={cn("inline-flex h-10 cursor-pointer items-center rounded-full px-3.5 text-sm font-medium text-ink transition-colors hover:bg-paper focus-visible:outline-2 focus-visible:outline-primary max-sm:px-2", open && "bg-paper")}
      >
        {value}
      </button>
      {open ? (
        <div ref={takeFocus} tabIndex={-1} role="radiogroup" aria-label="Spoken language" className="absolute right-0 top-full z-30 mt-2 grid w-44 max-sm:left-4 max-sm:right-auto max-sm:top-auto gap-1 rounded-3xl border border-hairline bg-paper p-2 shadow-card outline-none">
          {all.map((language) => (
            <button
              key={language}
              type="button"
              role="radio"
              aria-checked={language === value}
              onClick={() => {
                setOpen(false);
                if (language !== value) onChange(language);
              }}
              className={cn("h-10 cursor-pointer rounded-full px-4 text-left text-sm font-medium text-ink transition-colors hover:bg-cloud focus-visible:outline-2 focus-visible:outline-primary", language === value && "bg-cloud")}
            >
              {language}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
