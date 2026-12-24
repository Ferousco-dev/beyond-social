"use client";

import { Check, Pencil } from "@/components/icons";
import { useState } from "react";

import { PlatformLogo } from "@/components/brand/platform-logo";
import { cn } from "@/lib/utils";

import { parseDimension } from "./format.ts";
import type { RATIOS } from "./types";

type Ratio = (typeof RATIOS)[number];

/** The formats on offer: a platform's own size, named by its logo and its proportions. */
const PRESETS = [
  { platform: "TikTok", logo: "tiktok", name: "TikTok", ratio: "9:16", fill: "#000000" },
  { platform: "Instagram Reels", logo: "instagram", name: "Instagram", ratio: "9:16", fill: "#FF0069" },
] as const;

/**
 * The video's format: TikTok or Instagram (both 9:16), or Custom, which turns
 * into a small box in place for a size such as 16:9, set with Enter.
 */
export function FormatPicker({
  platform,
  ratio,
  onChange,
}: {
  platform: string;
  ratio: Ratio;
  onChange: (patch: { platform?: string; aspectRatio?: Ratio }) => void;
}) {
  const custom = !PRESETS.some((preset) => preset.platform === platform);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [invalid, setInvalid] = useState(false);

  function apply(): void {
    const next = parseDimension(draft);
    if (!next) {
      setInvalid(true);
      return;
    }
    onChange({ platform: "", aspectRatio: next });
    setEditing(false);
    setInvalid(false);
  }

  const item = "group flex w-10 shrink-0 cursor-pointer flex-col items-center gap-1.5 focus-visible:outline-none";
  const ring = (selected: boolean): string =>
    cn(
      "flex size-9 items-center justify-center rounded-full ring-offset-2 ring-offset-background transition group-focus-visible:ring-2 group-focus-visible:ring-ink/40",
      selected ? "ring-2 ring-primary" : "ring-1 ring-hairline group-hover:ring-ink-soft",
    );
  const name = (selected: boolean): string => cn("whitespace-nowrap text-[11px]", selected ? "font-medium text-primary" : "text-ink-soft");
  const customOn = editing || custom;

  return (
    <div className="flex flex-col gap-2">
      <ul className="-mx-1 flex gap-2 px-1 py-1" role="group" aria-label="Format">
        {PRESETS.map((preset) => {
          const selected = !editing && platform === preset.platform;
          return (
            <li key={preset.platform}>
              <button
                type="button"
                aria-pressed={selected}
                aria-label={`${preset.name}, ${preset.ratio}`}
                onClick={() => {
                  setEditing(false);
                  onChange({ platform: preset.platform, aspectRatio: preset.ratio });
                }}
                className={item}
              >
                <span className={ring(selected)} style={{ background: preset.fill }}>
                  <PlatformLogo platform={preset.logo} colour={false} className="size-4 text-white" />
                </span>
                <span className={name(selected)}>{preset.name}</span>
              </button>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            aria-pressed={customOn}
            onClick={() => {
              setDraft(custom ? ratio : "");
              setEditing(true);
            }}
            className={item}
          >
            <span
              className={cn(
                "flex size-9 items-center justify-center rounded-full border border-dashed text-[11px] tabular-nums group-focus-visible:ring-2 group-focus-visible:ring-ink/40",
                customOn ? "border-primary text-primary" : "border-ink-soft/60 text-ink-soft group-hover:text-ink",
              )}
            >
              {custom ? ratio : <Pencil className="size-3.5" aria-hidden />}
            </span>
            <span className={name(customOn)}>Custom</span>
          </button>
        </li>
      </ul>
      {editing ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            apply();
          }}
          className={cn("inline-flex h-9 w-fit items-center rounded-full border bg-paper pl-3 pr-1", invalid ? "border-destructive" : "border-hairline focus-within:border-ink/30")}
        >
          <input
            autoFocus
            onFocus={(event) => event.currentTarget.select()}
            aria-label="Custom size, like 16:9"
            aria-invalid={invalid}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              setInvalid(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") setEditing(false);
            }}
            placeholder="16:9"
            maxLength={11}
            className="w-16 bg-transparent text-sm tabular-nums text-ink outline-none placeholder:text-ink-soft"
          />
          <button type="submit" aria-label="Use this size" className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-cloud hover:text-ink">
            <Check className="size-3.5" aria-hidden />
          </button>
        </form>
      ) : null}
    </div>
  );
}
