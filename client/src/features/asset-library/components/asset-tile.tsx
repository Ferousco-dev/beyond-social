"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useRef, useState } from "react";
import { AudioLines, Check, FolderInput, Mic, MoreHorizontal, Pause, Play, Trash2, X } from "@/components/icons";

import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

import { givenName } from "../labels";
import { KIND_META, type LibraryGroup } from "../types";
import type { ShownAsset } from "../use-asset-library";

interface Keep {
  readonly id: string;
  readonly label: string;
  readonly onKeep: () => void;
}

/** One asset: its preview, an editable label, and a menu to file or delete it. */
export function AssetTile({
  asset,
  groups,
  refused = false,
  everywhere = false,
  onRelabel,
  onMove,
  onRemove,
  onTakeOff,
  onAnother,
  ticked = false,
  number = null,
  onTick,
  keeps = [],
}: {
  asset: ShownAsset;
  groups: readonly LibraryGroup[];
  /** A video could not be made from it. */
  refused?: boolean;
  /** It is in every asset, so deleting it takes it out of all of them. */
  everywhere?: boolean;
  onRelabel: (label: string) => void;
  onMove: (groupId: string | null) => void;
  onRemove: () => void;
  /** Takes a voice off the asset it is shown in, and only that one. */
  onTakeOff?: () => void;
  /** Gives the asset it is shown in another voice. */
  onAnother?: () => void;
  /** Picked for a video. */
  ticked?: boolean;
  /** Where a picked photo plays in the video. */
  number?: number | null;
  /** Missing for a file no video can use yet. */
  onTick?: () => void;
  /** Gives an import it came with a card of its own. */
  keeps?: readonly Keep[];
}) {
  const [draft, setDraft] = useState<string | null>(null);

  function commit(): void {
    const label = draft?.trim() ?? "";
    setDraft(null);
    if (label !== "" && label !== asset.label) onRelabel(label);
  }

  if (asset.file_kind === "audio") {
    return <AudioTile asset={asset} refused={refused} groups={groups} everywhere={everywhere} onMove={onMove} onRemove={onRemove} onTakeOff={onTakeOff} onAnother={onAnother} ticked={ticked} onTick={onTick} />;
  }

  return (
    <li className={cn("flex w-24 shrink-0 flex-col gap-1.5", asset.pending && "opacity-70")}>
      <div className="relative size-24">
        <div className={cn("relative size-full overflow-hidden bg-paper", asset.kind === "face" ? "rounded-full" : "rounded-2xl", ticked ? "ring-2 ring-primary ring-offset-2 ring-offset-cloud" : refused && "ring-2 ring-destructive")}>
          <Preview asset={asset} />
        </div>
        {onTick && !asset.pending ? (
          <button
            type="button"
            role="checkbox"
            aria-checked={ticked}
            aria-label={number === null ? `Pick ${asset.label}` : `Pick ${asset.label}, number ${number}`}
            onClick={onTick}
            className={cn("absolute inset-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary", asset.kind === "face" ? "rounded-full" : "rounded-2xl")}
          >
            <span aria-hidden className={cn("absolute grid size-6 place-items-center rounded-full text-xs font-semibold tabular-nums text-white", asset.kind === "face" ? "right-0 top-0" : "right-1.5 top-1.5", ticked ? "bg-primary" : "border-2 border-white/90 bg-black/25")}>
              {ticked ? (number ?? <Check className="size-3.5" />) : null}
            </span>
          </button>
        ) : null}
        {asset.pending ? (
          <span className="absolute inset-0 flex items-center justify-center bg-paper/40" aria-label="Uploading">
            <Spinner className="size-5" />
          </span>
        ) : null}
      </div>
      <div className="flex h-7 items-center">
        <input
          value={draft ?? givenName(asset.label)}
          disabled={asset.pending}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
            if (event.key === "Escape") setDraft(null);
          }}
          maxLength={60}
          aria-label={`Name of ${asset.label}`}
          placeholder="Name it"
          className="h-7 min-w-0 flex-1 truncate border-0 bg-transparent text-[13px] font-semibold text-ink placeholder:font-medium placeholder:text-ink-soft focus:shadow-[inset_0_-1.5px_0_currentColor] focus:outline-none"
        />
        {asset.pending ? null : <TileMenu asset={asset} groups={groups} everywhere={everywhere} onMove={onMove} onRemove={onRemove} keeps={keeps} />}
      </div>
    </li>
  );
}

/** A sound is a slim row: play, name, menu. A big picture card has nothing to show for it. */
function AudioTile({
  asset,
  refused,
  groups,
  everywhere,
  onMove,
  onRemove,
  onTakeOff,
  onAnother,
  ticked,
  onTick,
}: {
  asset: ShownAsset;
  refused: boolean;
  groups: readonly LibraryGroup[];
  everywhere: boolean;
  onMove: (groupId: string | null) => void;
  onRemove: () => void;
  onTakeOff?: () => void;
  onAnother?: () => void;
  ticked: boolean;
  onTick?: () => void;
}) {
  const player = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const toggle = (): void => {
    const audio = player.current;
    if (!audio) return;
    if (audio.paused) void audio.play().catch(() => setPlaying(false));
    else audio.pause();
  };
  return (
    <li className={cn("flex min-w-56 items-center gap-3 rounded-full bg-paper p-1.5 pr-2", asset.pending && "opacity-70", ticked ? "ring-2 ring-primary" : refused && "ring-2 ring-destructive")}>
      <button
        type="button"
        onClick={toggle}
        disabled={!asset.url || asset.pending}
        aria-label={playing ? `Pause ${asset.label}` : `Play ${asset.label}`}
        className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-cloud text-ink hover:bg-ink hover:text-paper focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-default disabled:opacity-50"
      >
        {asset.pending ? <Spinner className="size-4" /> : playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
      </button>
      {asset.url ? (
        <audio ref={player} src={asset.url} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
      ) : null}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">{asset.label}</p>
        <p className="text-xs text-ink-soft">{KIND_META[asset.kind].plural.replace(/s$/u, "")}</p>
        </div>
      {asset.pending ? null : (
        <div className="flex shrink-0 items-center gap-1">
          {onTick ? (
            <button
              type="button"
              role="checkbox"
              aria-checked={ticked}
              aria-label={`Pick ${asset.label}`}
              onClick={onTick}
              className={cn("grid size-6 cursor-pointer place-items-center rounded-full border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary", ticked ? "border-primary bg-primary text-primary-foreground" : "border-ink/25 hover:border-ink/50")}
            >
              {ticked ? <Check className="size-3.5" aria-hidden /> : null}
            </button>
          ) : null}
          <TileMenu asset={asset} groups={groups} everywhere={everywhere} onMove={onMove} onRemove={onRemove} onAnother={onAnother} />
          {onTakeOff ? (
            <button
              type="button"
              onClick={onTakeOff}
              aria-label={`Take ${asset.label} off this asset`}
              title="Take off this asset"
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-cloud hover:text-ink focus-visible:bg-cloud focus-visible:text-ink focus-visible:outline-none"
            >
              <X className="size-4" aria-hidden />
            </button>
          ) : null}
        </div>
      )}
    </li>
  );
}

function Preview({ asset }: { asset: ShownAsset }) {
  if (!asset.url) return <Placeholder />;
  if (asset.file_kind === "audio") {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-3">
        <AudioLines className="size-10 text-ink-soft" aria-hidden />
        <audio src={asset.url} controls preload="none" className="w-full" aria-label={`Play ${asset.label}`} />
      </div>
    );
  }
  if (asset.file_kind === "video") {
    return <video src={asset.url} muted playsInline loop preload="metadata" className="h-full w-full object-cover" onMouseEnter={(e) => void e.currentTarget.play().catch(() => undefined)} onMouseLeave={(e) => e.currentTarget.pause()} />;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={asset.url} alt={asset.label} loading="lazy" decoding="async" className="h-full w-full object-cover" />;
}

function Placeholder() {
  return <div className="flex h-full items-center justify-center text-xs text-ink-soft">Preview unavailable</div>;
}

const itemClass =
  "flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-cloud";

/** Filing and deleting, kept in one menu so the tile shows only its picture and name. */
function TileMenu({
  asset,
  groups,
  everywhere,
  onMove,
  onRemove,
  onAnother,
  keeps = [],
}: {
  asset: ShownAsset;
  groups: readonly LibraryGroup[];
  everywhere: boolean;
  onMove: (groupId: string | null) => void;
  onRemove: () => void;
  onAnother?: () => void;
  keeps?: readonly Keep[];
}) {
  const current = asset.group_id ?? null;
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label={`Options for ${asset.label}`}
        className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-cloud hover:text-ink focus-visible:bg-cloud focus-visible:text-ink focus-visible:outline-none"
      >
        <MoreHorizontal className="size-4" aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-48 rounded-lg border border-hairline bg-paper p-1 text-ink shadow-card">
          {onAnother ? (
            <DropdownMenu.Item onSelect={onAnother} className={itemClass}>
              <Mic className="size-4 text-ink-soft" aria-hidden />
              Use another voice
            </DropdownMenu.Item>
          ) : null}
          {keeps.map((keep) => (
            <DropdownMenu.Item key={keep.id} onSelect={keep.onKeep} className={itemClass}>
              <FolderInput className="size-4 shrink-0 text-ink-soft" aria-hidden />
              <span className="max-w-64 truncate">{keep.label}</span>
            </DropdownMenu.Item>
          ))}
          {groups.length > 0 && !everywhere ? (
            <DropdownMenu.Sub>
              <DropdownMenu.SubTrigger className={itemClass}>
                <FolderInput className="size-4 text-ink-soft" aria-hidden />
                Move to
              </DropdownMenu.SubTrigger>
              <DropdownMenu.Portal>
                <DropdownMenu.SubContent sideOffset={4} className="z-50 max-h-72 min-w-44 overflow-y-auto rounded-lg border border-hairline bg-paper p-1 text-ink shadow-card">
                  {groups.map((group) => (
                    <DropdownMenu.Item key={group.id} onSelect={() => onMove(group.id)} disabled={group.id === current} className={cn(itemClass, "justify-between data-[disabled]:cursor-default data-[disabled]:text-ink-soft")}>
                      <span className="truncate">{group.name}</span>
                      {group.id === current ? <Check className="size-4" aria-hidden /> : null}
                    </DropdownMenu.Item>
                  ))}
                </DropdownMenu.SubContent>
              </DropdownMenu.Portal>
            </DropdownMenu.Sub>
          ) : null}
          <DropdownMenu.Item onSelect={onRemove} className={cn(itemClass, "text-destructive")}>
            <Trash2 className="size-4" aria-hidden />
            {everywhere ? "Delete from every asset" : "Delete"}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
