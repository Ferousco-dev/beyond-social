"use client";

import { type ReactNode } from "react";

import { AudioLines, Check, ImageIcon, Video } from "@/components/icons";
import { cn } from "@/lib/utils";

import { type LibraryAsset } from "../types";

const box = (on: boolean): string =>
  cn("grid size-5 shrink-0 place-items-center rounded-md border transition-colors", on ? "border-primary bg-primary text-primary-foreground" : "border-ink-soft/40 bg-paper");

function Thumb({ item }: { item: LibraryAsset }): ReactNode {
  const Icon = item.kind === "voice" ? AudioLines : item.file_kind === "video" ? Video : ImageIcon;
  return (
    <span className="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-cloud text-ink-soft">
      <Icon className="size-4" aria-hidden />
      {item.file_kind === "image" && item.url ? <span aria-hidden className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${JSON.stringify(item.url)})` }} /> : null}
    </span>
  );
}

/**
 * What a group holds, as a list a person ticks: one row for everything, then
 * a row each with its picture. `left` holds only what was switched off.
 */
export function GroupChecklist({
  choices,
  left,
  onChange,
}: {
  choices: readonly LibraryAsset[];
  left: ReadonlySet<string>;
  onChange: (left: ReadonlySet<string>) => void;
}): ReactNode {
  const kept = choices.filter((choice) => !left.has(choice.id)).length;
  const all = kept === choices.length;
  const row = "flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-cloud/60 focus-visible:bg-cloud/60 focus-visible:outline-none";

  function toggle(id: string): void {
    const next = new Set(left);
    if (!next.delete(id)) next.add(id);
    onChange(next);
  }

  return (
    <div className="overflow-hidden rounded-xl border border-hairline bg-paper">
      <button type="button" role="checkbox" aria-checked={all} onClick={() => onChange(all ? new Set(choices.map((choice) => choice.id)) : new Set())} className={cn(row, "border-b border-hairline")}>
        <span className={box(all)}>{all ? <Check className="size-3.5" aria-hidden /> : null}</span>
        <span className="flex-1 text-sm font-medium text-ink">Everything</span>
        <span className="text-xs tabular-nums text-ink-soft">
          {kept} of {choices.length}
        </span>
      </button>
      <ul className="max-h-52 divide-y divide-hairline overflow-y-auto">
        {choices.map((choice) => {
          const on = !left.has(choice.id);
          return (
            <li key={choice.id}>
              <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(choice.id)} className={row}>
                <span className={box(on)}>{on ? <Check className="size-3.5" aria-hidden /> : null}</span>
                <Thumb item={choice} />
                <span className={cn("min-w-0 flex-1 truncate text-sm", on ? "text-ink" : "text-ink-soft")}>{choice.label}</span>
                <span className="text-xs text-ink-soft">{choice.kind === "voice" ? "Voice" : "Place"}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
