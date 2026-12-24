"use client";

import { type ReactNode } from "react";

import { Check } from "@/components/icons";
import { cn } from "@/lib/utils";

import { type LibraryAsset } from "../types";

/**
 * What a group holds, as pills a person ticks on and off. Everything is on
 * until it is left out, so `left` holds only what was switched off.
 */
export function GroupPicks({
  choices,
  left,
  onChange,
  className,
}: {
  choices: readonly LibraryAsset[];
  left: ReadonlySet<string>;
  onChange: (left: ReadonlySet<string>) => void;
  className?: string;
}): ReactNode {
  function toggle(id: string): void {
    const next = new Set(left);
    if (!next.delete(id)) next.add(id);
    onChange(next);
  }

  return (
    <ul className={cn("flex flex-wrap gap-2", className)}>
      {choices.map((choice) => {
        const on = !left.has(choice.id);
        return (
          <li key={choice.id}>
            <button
              type="button"
              role="checkbox"
              aria-checked={on}
              onClick={() => toggle(choice.id)}
              className={cn(
                "inline-flex h-9 max-w-64 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                on ? "border-primary bg-primary/10 text-ink" : "border-hairline text-ink-soft hover:border-ink/30 hover:text-ink",
              )}
            >
              {on ? <Check className="size-3.5 shrink-0 text-primary" aria-hidden /> : null}
              <span className="truncate">{choice.label}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
