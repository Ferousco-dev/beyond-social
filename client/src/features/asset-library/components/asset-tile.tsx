"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useRef, useState } from "react";
import { AudioLines, Check, FolderInput, MoreHorizontal, Pause, Play, ShieldCheck, Trash2 } from "@/components/icons";

import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

import { KIND_META, needsConsent, type LibraryGroup } from "../types";
import type { ShownAsset } from "../use-asset-library";

/** One asset: its preview, an editable label, consent for people, and a menu to file or delete it. */
export function AssetTile({
  asset,
  showKind,
  groups,
  onRelabel,
  onConsent,
  onMove,
  onRemove,
}: {
  asset: ShownAsset;
  showKind: boolean;
  groups: readonly LibraryGroup[];
  onRelabel: (label: string) => void;
  onConsent: () => void;
  onMove: (groupId: string | null) => void;
  onRemove: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(asset.label);
  const meta = KIND_META[asset.kind];

  function commit(): void {
    setEditing(false);
    const label = draft.trim();
    if (label !== "" && label !== asset.label) onRelabel(label);
    else setDraft(asset.label);
  }

  if (asset.file_kind === "audio") {
    return <AudioTile asset={asset} showKind={showKind} groups={groups} onConsent={onConsent} onMove={onMove} onRemove={onRemove} />;
  }

  return (
    <li className={cn("group flex flex-col overflow-hidden rounded-xl border border-hairline bg-paper", asset.pending && "opacity-70")}>
      <div className="relative aspect-[4/5] bg-cloud">
        <Preview asset={asset} />
        {asset.pending ? (
          <span className="absolute inset-0 flex items-center justify-center bg-paper/40" aria-label="Uploading">
            <Spinner className="size-5" />
          </span>
        ) : (
          <TileMenu asset={asset} groups={groups} onMove={onMove} onRemove={onRemove} />
        )}
      </div>

      <div className="flex flex-col gap-1.5 p-3">
        {editing ? (
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter") commit();
              if (event.key === "Escape") {
                setDraft(asset.label);
                setEditing(false);
              }
            }}
            maxLength={60}
            aria-label="Label"
            autoFocus
            className="-mx-1 h-7 rounded-md border border-hairline bg-paper px-1 text-sm font-medium text-ink focus:outline-none focus:border-ink/30 focus:ring-4 focus:ring-ink/5"
          />
        ) : (
          <button
            type="button"
            disabled={asset.pending}
            onClick={() => setEditing(true)}
            title="Rename"
            className="-mx-1 cursor-text truncate rounded-md px-1 text-left text-sm font-medium text-ink hover:bg-cloud focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-default disabled:hover:bg-transparent"
          >
            {asset.label}
          </button>
        )}
        <div className="flex items-center justify-between gap-2 text-xs text-ink-soft">
          <span className="capitalize">{showKind ? meta.singular : asset.file_kind || meta.singular}</span>
          <ConsentBadge asset={asset} onConsent={onConsent} />
        </div>
      </div>
    </li>
  );
}

/** A sound is a slim row: play, name, menu. A big picture card has nothing to show for it. */
function AudioTile({
  asset,
  showKind,
  groups,
  onConsent,
  onMove,
  onRemove,
}: {
  asset: ShownAsset;
  showKind: boolean;
  groups: readonly LibraryGroup[];
  onConsent: () => void;
  onMove: (groupId: string | null) => void;
  onRemove: () => void;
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
    <li className={cn("flex items-center gap-3 rounded-xl border border-hairline bg-paper p-2.5", asset.pending && "opacity-70")}>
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
        <div className="flex items-center gap-3 text-xs text-ink-soft">
          <span className="capitalize">{showKind ? KIND_META[asset.kind].singular : "Track"}</span>
          <ConsentBadge asset={asset} onConsent={onConsent} />
        </div>
      </div>
      {asset.pending ? null : <TileMenu asset={asset} groups={groups} onMove={onMove} onRemove={onRemove} inline />}
    </li>
  );
}

/** The consent step for a face or voice: a button until it is given, then a tick. Every tile shows it. */
function ConsentBadge({ asset, onConsent }: { asset: ShownAsset; onConsent: () => void }) {
  if (!needsConsent(asset.kind) || asset.pending) return null;
  if (asset.consent_at !== null) {
    return (
      <span className="inline-flex items-center gap-1 text-success">
        <Check className="size-3.5" aria-hidden />
        Consented
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onConsent}
      className="inline-flex cursor-pointer items-center gap-1 font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
    >
      <ShieldCheck className="size-3.5" aria-hidden />
      Confirm consent
    </button>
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
  onMove,
  onRemove,
  inline = false,
}: {
  asset: ShownAsset;
  groups: readonly LibraryGroup[];
  onMove: (groupId: string | null) => void;
  onRemove: () => void;
  /** Sits in a row and always shows, instead of floating over a picture on hover. */
  inline?: boolean;
}) {
  const current = asset.group_id ?? null;
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label={`Options for ${asset.label}`}
        className={cn(
          "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-primary",
          inline
            ? "hover:bg-cloud"
            : "absolute right-2 top-2 bg-paper/90 opacity-0 shadow-sm transition-opacity focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100",
        )}
      >
        <MoreHorizontal className="size-4" aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-48 rounded-lg border border-hairline bg-paper p-1 text-ink shadow-card">
          {groups.length > 0 ? (
            <DropdownMenu.Sub>
              <DropdownMenu.SubTrigger className={itemClass}>
                <FolderInput className="size-4 text-ink-soft" aria-hidden />
                Move to group
              </DropdownMenu.SubTrigger>
              <DropdownMenu.Portal>
                <DropdownMenu.SubContent sideOffset={4} className="z-50 max-h-72 min-w-44 overflow-y-auto rounded-lg border border-hairline bg-paper p-1 text-ink shadow-card">
                  {groups.map((group) => (
                    <DropdownMenu.Item key={group.id} onSelect={() => onMove(group.id)} disabled={group.id === current} className={cn(itemClass, "justify-between data-[disabled]:cursor-default data-[disabled]:text-ink-soft")}>
                      <span className="truncate">{group.name}</span>
                      {group.id === current ? <Check className="size-4" aria-hidden /> : null}
                    </DropdownMenu.Item>
                  ))}
                  {current ? (
                    <>
                      <DropdownMenu.Separator className="my-1 h-px bg-hairline" />
                      <DropdownMenu.Item onSelect={() => onMove(null)} className={itemClass}>
                        Take out of group
                      </DropdownMenu.Item>
                    </>
                  ) : null}
                </DropdownMenu.SubContent>
              </DropdownMenu.Portal>
            </DropdownMenu.Sub>
          ) : null}
          <DropdownMenu.Item onSelect={onRemove} className={cn(itemClass, "text-destructive")}>
            <Trash2 className="size-4" aria-hidden />
            Delete
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
