"use client";

import { useState, type ReactNode } from "react";

import { Check, ChevronLeft, Play, Plus } from "@/components/icons";
import { Spinner } from "@/components/ui/spinner";
import { usable } from "@/features/asset-library/group-video";
import { type LibraryAsset, type LibraryGroup } from "@/features/asset-library/types";
import { cn } from "@/lib/utils";

import { togglePick, wholeAsset } from "../start-video";
import { OptionSheet } from "./option-sheet";
import { PickedMedia } from "./picked-media";
import { PlayVoice } from "./play-voice";

export interface AssetCard {
  readonly group: LibraryGroup;
  readonly items: readonly LibraryAsset[];
}

/** The saved assets. Open one, tick what goes in the video, go back for another. */
export function AssetPicker({
  open,
  cards,
  loading,
  error,
  picked,
  onChange,
  onAdd,
  onClose,
}: {
  open: boolean;
  cards: readonly AssetCard[];
  loading: boolean;
  error: string | null;
  picked: readonly LibraryAsset[];
  onChange: (picked: LibraryAsset[]) => void;
  /** New photos or videos, added without leaving the video. */
  onAdd: () => void;
  onClose: () => void;
}): ReactNode {
  const [openId, setOpenId] = useState<string | null>(null);
  const shown = cards.length === 1 ? cards[0] : cards.find((card) => card.group.id === openId);
  const isPicked = (item: LibraryAsset): boolean => picked.some((other) => other.id === item.id);

  function close(): void {
    setOpenId(null);
    onClose();
  }

  function add(): void {
    setOpenId(null);
    onAdd();
  }

  return (
    <OptionSheet open={open} title={shown ? shown.group.name : "Your assets"} onClose={close}>
      {loading ? (
        <div className="grid h-40 place-items-center">
          <Spinner className="size-5" />
        </div>
      ) : error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : cards.length === 0 ? (
        <button type="button" onClick={add} className="btn btn-primary btn-md">
          <Plus aria-hidden />
          Add photos
        </button>
      ) : shown ? (
        <OpenAsset
          card={shown}
          picked={picked}
          onToggle={(item) => onChange(togglePick(picked, item))}
          onAll={(on) => {
            const inside = usable(shown.items);
            const places = inside.filter((item) => item.kind === "environment");
            const others = picked.filter((item) => !places.some((place) => place.id === item.id));
            onChange(on ? wholeAsset([...others, ...inside]) : others);
          }}
          onBack={cards.length > 1 ? () => setOpenId(null) : null}
          onAdd={add}
          onDone={close}
        />
      ) : (
        <ul className="grid grid-cols-2 gap-4 pt-1.5 sm:grid-cols-3">
          {cards.map(({ group, items }) => {
            const places = usable(items).filter((item) => item.kind === "environment");
            const count = places.filter(isPicked).length;
            const covers = (places.length > 0 ? places : usable(items)).slice(0, places.length >= 4 ? 4 : 1);
            return (
              <li key={group.id}>
                <button type="button" onClick={() => setOpenId(group.id)} className="group w-full cursor-pointer rounded-2xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                  <span className={cn("relative grid aspect-square overflow-hidden rounded-2xl bg-cloud", covers.length === 4 && "grid-cols-2 grid-rows-2 gap-0.5", count > 0 && "outline-2 outline-offset-2 outline-primary")}>
                    {covers.map((item) => (
                      <span key={item.id} className="relative min-h-0 overflow-hidden">
                        <PickedMedia asset={item} />
                      </span>
                    ))}
                    {count > 0 ? <span className="absolute right-2 top-2 grid h-6 min-w-6 place-items-center rounded-full bg-primary px-1.5 text-xs font-semibold tabular-nums text-primary-foreground">{count}</span> : null}
                  </span>
                  <span className="mt-2 block truncate text-sm font-semibold text-ink">{group.name}</span>
                </button>
              </li>
            );
          })}
          <li>
            <AddTile onAdd={add} className="aspect-square" />
          </li>
        </ul>
      )}
    </OptionSheet>
  );
}

function OpenAsset({
  card,
  picked,
  onToggle,
  onAll,
  onBack,
  onAdd,
  onDone,
}: {
  card: AssetCard;
  picked: readonly LibraryAsset[];
  onToggle: (item: LibraryAsset) => void;
  onAll: (on: boolean) => void;
  onBack: (() => void) | null;
  onAdd: () => void;
  onDone: () => void;
}): ReactNode {
  const items = usable(card.items);
  const people = items.filter((item) => item.kind === "face");
  const voices = items.filter((item) => item.kind === "voice");
  const places = items.filter((item) => item.kind === "environment");
  const order = picked.filter((item) => item.kind === "environment").map((item) => item.id);
  const isPicked = (item: LibraryAsset): boolean => picked.some((other) => other.id === item.id);
  const all = places.length > 0 && places.every(isPicked);
  return (
    <div className="flex flex-col gap-5">
      {people.length + voices.length > 0 ? (
        <div className="flex flex-wrap gap-2 pt-1">
          {people.map((item) => (
            <button
              key={item.id}
              type="button"
              role="checkbox"
              aria-checked={isPicked(item)}
              aria-label={item.label}
              onClick={() => onToggle(item)}
              className={cn("flex h-16 min-w-0 cursor-pointer items-center gap-3 rounded-full bg-cloud p-1.5 pr-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary", isPicked(item) ? null : "text-ink-soft")}
            >
              <span className={cn("relative size-[52px] shrink-0 overflow-hidden rounded-full transition-opacity", isPicked(item) ? null : "opacity-50")}>
                <PickedMedia asset={item} />
              </span>
              <span className="max-w-40 truncate text-sm font-semibold">{item.label}</span>
              <Tick on={isPicked(item)} />
            </button>
          ))}
          {voices.map((item) => (
            <span key={item.id} className="flex h-16 items-center rounded-full bg-cloud p-1.5 pr-4">
              <span className={cn("transition-opacity", isPicked(item) ? null : "opacity-50")}>
                <PlayVoice asset={item} />
              </span>
              <button
                type="button"
                role="checkbox"
                aria-checked={isPicked(item)}
                aria-label="Voice"
                onClick={() => onToggle(item)}
                className="cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Tick on={isPicked(item)} />
              </button>
            </span>
          ))}
        </div>
      ) : null}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {places.map((item) => {
          const at = order.indexOf(item.id);
          const on = at !== -1;
          return (
            <li key={item.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                aria-label={on ? `${item.label}, number ${at + 1}` : item.label}
                onClick={() => onToggle(item)}
                className={cn(
                  "relative block aspect-[4/5] w-full cursor-pointer overflow-hidden rounded-2xl border-4 bg-cloud transition-[border-color,transform,box-shadow] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:scale-[0.98] motion-reduce:transition-none",
                  on ? "border-white shadow-[0_6px_20px_rgb(0_0_0/0.25)]" : "border-transparent",
                )}
              >
                <span className={cn("absolute inset-0 transition-opacity", on ? null : "opacity-45 hover:opacity-75")}>
                  <PickedMedia asset={item} />
                </span>
                <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-gradient-to-t from-black/75 to-transparent px-3 pb-2.5 pt-10 text-left text-[13px] font-semibold text-white">
                  {item.file_kind === "video" ? <Play className="size-3 shrink-0" /> : null}
                  <span className="truncate">{item.label}</span>
                </span>
                <span aria-hidden className={cn("absolute right-2 top-2 grid size-7 place-items-center rounded-full text-[13px] font-semibold text-white", on ? "bg-primary" : "border-2 border-white/80 bg-black/25")}>
                  {on ? at + 1 : null}
                </span>
              </button>
            </li>
          );
        })}
        <li>
          <AddTile onAdd={onAdd} className="aspect-[4/5]" />
        </li>
      </ul>
      <div className="flex items-center gap-2">
        {onBack ? (
          <button type="button" onClick={onBack} className="btn btn-secondary btn-md">
            <ChevronLeft aria-hidden />
            All assets
          </button>
        ) : null}
        {places.length > 1 ? (
          <button type="button" onClick={() => onAll(!all)} className="btn btn-secondary btn-md">
            {all ? "Clear" : "Select all"}
          </button>
        ) : null}
        <button type="button" onClick={onDone} className="btn btn-primary btn-md ml-auto">
          Done
        </button>
      </div>
    </div>
  );
}

/** Brings in photos or videos that are not saved yet. */
function AddTile({ onAdd, className }: { onAdd: () => void; className: string }): ReactNode {
  return (
    <button
      type="button"
      onClick={onAdd}
      className={cn("flex w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl bg-primary/10 text-[13px] font-semibold text-primary transition-colors hover:bg-primary/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary", className)}
    >
      <Plus className="size-5" aria-hidden />
      Add new
    </button>
  );
}

function Tick({ on }: { on: boolean }): ReactNode {
  return (
    <span aria-hidden className={cn("grid size-6 shrink-0 place-items-center rounded-full border", on ? "border-primary bg-primary text-primary-foreground" : "border-ink/25")}>
      {on ? <Check className="size-3.5" /> : null}
    </span>
  );
}
