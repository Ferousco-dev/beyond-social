"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useState, type ReactNode } from "react";

import { Film, Mic, MoreHorizontal, Pencil, Plus, Trash2, X } from "@/components/icons";
import { EmptyScreen } from "@/components/ui/empty-art";
import { ReferenceSheet } from "@/features/new-video/components/reference-sheet";
import { referenceVideoUrl } from "@/features/new-video/copy-actions";
import { savedReference, useReference } from "@/features/new-video/use-reference";
import { useLoad } from "@/lib/hooks/use-load";
import { useOnMount } from "@/lib/hooks/use-page-effects";
import { cn } from "@/lib/utils";

import { cardsOf, referenceOf, sharedPerson } from "../cards";
import { fixCard, rememberSwap, type Fix } from "../fix";
import { freeLabel } from "../labels";
import { fileProblem, KIND_META, MAX_GROUP_NAME, type AssetKind, type LibraryAsset, type LibraryGroup, type SavedReference } from "../types";
import { useAssetLibrary, type ShownAsset } from "../use-asset-library";
import { AddAssetPanel } from "./add-asset-panel";
import { AssetTile } from "./asset-tile";
import { FixBar } from "./fix-bar";
import { GroupNotesForm } from "./group-notes";
import { GroupVideoButton } from "./group-video-start";
import { ReferenceTile } from "./reference-tile";

const ADD = "flex size-24 shrink-0 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl bg-primary/10 text-[13px] font-semibold text-primary transition-colors hover:bg-primary/15 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary";
const ITEM = "flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-cloud";

/**
 * One card per asset, each holding all a video needs: a face, a voice, photos,
 * videos and notes. The face and voice from setup are in every one, until an
 * asset is given its own.
 */
export function AssetLibrary({ initial, initialGroups = [], fix = null }: { initial: readonly LibraryAsset[]; initialGroups?: readonly LibraryGroup[]; /** A file a video was refused for, to be changed here. */ fix?: Fix | null }) {
  const library = useAssetLibrary(initial, initialGroups);
  const { groups, error, dismissError } = library;
  const [naming, setNaming] = useState(false);
  const [fixGroup] = useState(() => (fix ? (fixCard(cardsOf(initialGroups, initial), fix)?.group.id ?? null) : null));
  const [instead, setInstead] = useState<string | null>(null);
  const [casting, setCasting] = useState<{ readonly group: string; readonly kind: "face" | "voice" } | null>(fix && fixGroup && fix.fix !== "place" ? { group: fixGroup, kind: fix.fix } : null);
  useOnMount(() => {
    if (fixGroup) document.getElementById(`group-${fixGroup}`)?.scrollIntoView({ block: "start" });
  });
  const [problem, setProblem] = useState<string | null>(null);

  const files = [...library.assets].reverse();
  const cards = cardsOf(groups, files);
  const setup = groups.find((group) => group.kind === "person");
  const myVoice = sharedPerson(groups, files).some((file) => file.kind === "voice");
  const known = new Set(groups.map((group) => group.id));
  const loose = files.filter((file) => !file.group_id || !known.has(file.group_id));
  const labelsOf = (kind: AssetKind, except?: string): string[] => files.filter((file) => file.kind === kind && file.id !== except).map((file) => file.label);
  const replacement = instead ? files.find((file) => file.media_id === instead) : undefined;

  /** The new file takes the refused one's place when the video is tried again. */
  function swapped(kind: "voice" | "face" | "place", groupId: string | null, mediaId: string | null): void {
    if (!fix || !mediaId || kind !== fix.fix || groupId !== fixGroup) return;
    rememberSwap(fix.project, fix.media, mediaId);
    setInstead(mediaId);
  }
  const shownError = problem ?? error;

  const tile = (file: ShownAsset, group?: LibraryGroup): ReactNode => (
    <AssetTile
      key={file.id}
      asset={file}
      refused={fix !== null && !instead && group?.id === fixGroup && file.media_id === fix.media}
      groups={groups.filter((other) => other.kind !== "person")}
      everywhere={group !== undefined && file.group_id !== group.id}
      onRelabel={(label) => void library.relabel(file, freeLabel(label, labelsOf(file.kind, file.id)))}
      onConsent={() => void library.consent(file)}
      onMove={(groupId) => void library.move(file, groupId)}
      onRemove={() => library.remove(file)}
      {...(group && file.kind === "voice"
        ? {
            onTakeOff: () => (file.group_id === group.id ? library.remove(file) : void library.shareVoice(group, false)),
            ...(file.group_id === group.id ? {} : { onAnother: () => setCasting({ group: group.id, kind: "voice" }) }),
          }
        : {})}
    />
  );

  /** Pictures and videos go straight in. The person names them under each picture. */
  function addPlaces(groupId: string, chosen: readonly File[]): void {
    setProblem(null);
    const taken = labelsOf("environment");
    for (const file of chosen) {
      const refused = fileProblem("environment", file);
      if (refused) {
        setProblem(refused);
        continue;
      }
      const label = freeLabel(file.type.startsWith("video/") ? "Video" : "Photo", taken);
      taken.push(label);
      void library.add("environment", label, file, groupId).then((mediaId) => swapped("place", groupId, mediaId));
    }
  }

  return (
    <div className="flex flex-col gap-6" data-tour="assets-new-group">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-3xl">Assets</h1>
        <button type="button" onClick={() => setNaming(true)} data-tour="assets-add" className="btn btn-primary btn-md">
          <Plus aria-hidden />
          Add asset
        </button>
      </div>

      {shownError ? (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-ink">
          {shownError}
          <button
            type="button"
            onClick={() => {
              setProblem(null);
              dismissError();
            }}
            aria-label="Dismiss"
            className="cursor-pointer text-ink-soft hover:text-ink"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      ) : null}

      {fix ? <FixBar fix={fix} replacement={replacement} /> : null}

      {naming ? (
        <GroupNameForm
          initial={freeLabel(`Asset ${cards.length + 1}`, groups.map((group) => group.name))}
          submitLabel="Add"
          onCancel={() => setNaming(false)}
          onSubmit={async (name) => {
            if (await library.createGroup(name)) setNaming(false);
          }}
        />
      ) : null}

      {cards.length > 0 ? (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {cards.map(({ group, items }) => (
            <GroupSection
              key={group.id}
              group={group}
              items={items}
              tile={(file) => tile(file, group)}
              onRename={(name) => void library.renameGroup(group, name)}
              onNote={(about) => void library.noteGroup(group, about)}
              onFace={() => setCasting({ group: group.id, kind: "face" })}
              onVoice={() => setCasting({ group: group.id, kind: "voice" })}
              onMyVoice={myVoice && !group.shared_voice ? () => void library.shareVoice(group, true) : null}
              reference={referenceOf(groups, group.id)}
              onReference={(reference) => library.saveReference(group.id, reference)}
              onReferenceOff={(shared) => void (shared ? library.shareReference(group, false) : library.removeReference(group))}
              onReferenceDelete={(shared) => void library.removeReference(shared && setup ? setup : group)}
              onMyReference={setup?.reference && !group.shared_reference && group !== setup ? () => void library.shareReference(group, true) : null}
              onDelete={() => library.removeGroup(group)}
              onAdd={(chosen) => addPlaces(group.id, chosen)}
              panel={
                casting?.group === group.id ? (
                  <AddAssetPanel
                    key={casting.kind}
                    initialKind={casting.kind}
                    lockKind
                    initialGroupId={group.id}
                    onClose={() => setCasting(null)}
                    onPhoneSaved={() => {
                      setCasting(null);
                      void library.takePhoneVoice(group.id).then((mediaId) => swapped("voice", group.id, mediaId));
                    }}
                    onAdd={(kind, label, file, groupId) => {
                      setCasting(null);
                      void library.add(kind, freeLabel(label, labelsOf(kind)), file, groupId).then((mediaId) => {
                        if (kind === "face" || kind === "voice") swapped(kind, groupId, mediaId);
                      });
                    }}
                  />
                ) : null
              }
            />
          ))}
        </div>
      ) : null}

      {loose.length > 0 ? (
        <section aria-labelledby="loose-heading" className="flex flex-col gap-4 p-4 sm:p-5">
          <h2 id="loose-heading" className="text-base font-semibold text-ink">
            Other files
          </h2>
          <Tiles items={loose} tile={(file) => tile(file)} />
        </section>
      ) : cards.length === 0 && !naming ? (
        <EmptyScreen art="assets" title="Nothing here yet" body="Add an asset to make a video." />
      ) : null}
    </div>
  );
}

/** Pictures side by side with the add button next to the last one, and sounds under them. */
function Tiles({ items, tile, add, reference }: { items: readonly ShownAsset[]; tile: (asset: ShownAsset) => ReactNode; add?: ReactNode; reference?: ReactNode }): ReactNode {
  const sounds = items.filter((asset) => asset.file_kind === "audio");
  const pictures = items.filter((asset) => asset.file_kind !== "audio").sort((a, b) => Number(b.kind === "face") - Number(a.kind === "face"));
  return (
    <div className="flex flex-col gap-4">
      {pictures.length > 0 || add ? (
        <div className="flex items-start gap-3">
          {pictures.length > 0 ? <ul className={cn("-m-1 flex min-w-0 gap-3 p-1", add ? "overflow-x-auto [scrollbar-width:none]" : "flex-wrap")}>{pictures.map(tile)}</ul> : null}
          {add}
        </div>
      ) : null}
      {sounds.length > 0 || reference ? (
        <ul className="flex flex-wrap gap-2">
          {sounds.map(tile)}
          {reference}
        </ul>
      ) : null}
    </div>
  );
}

/** One asset: its name, everything in it, and its notes. */
function GroupSection({
  group,
  items,
  tile,
  panel,
  onAdd,
  onRename,
  onNote,
  onFace,
  onVoice,
  onMyVoice,
  reference,
  onReference,
  onReferenceOff,
  onReferenceDelete,
  onMyReference,
  onDelete,
}: {
  group: LibraryGroup;
  items: readonly ShownAsset[];
  tile: (asset: ShownAsset) => ReactNode;
  /** The form for giving it its own face or voice, when open. */
  panel: ReactNode;
  onAdd: (files: readonly File[]) => void;
  onRename: (name: string) => void;
  onNote: (about: string) => void;
  onFace: () => void;
  onVoice: () => void;
  /** Puts the voice from setup back on. Null when it is on already, or there is none. */
  onMyVoice: (() => void) | null;
  /** The video its movement follows, its own or the shared one. */
  reference: ReturnType<typeof referenceOf>;
  onReference: (reference: SavedReference) => Promise<void>;
  onReferenceOff: (shared: boolean) => void;
  onReferenceDelete: (shared: boolean) => void;
  /** Puts the shared reference back on. Null when it is on already, or there is none. */
  onMyReference: (() => void) | null;
  onDelete: () => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [noting, setNoting] = useState(false);
  const saved = items.filter((asset) => !asset.pending);
  const headingId = `group-${group.id}`;
  const [sheet, setSheet] = useState<"watch" | "add" | null>(null);
  const adding = useReference(({ key, url, mediaId }) => {
    void onReference({ key, url, ...(mediaId ? { media_id: mediaId } : {}) }).then(() => {
      adding.clear();
      setSheet(null);
    });
  });
  const mediaId = sheet === "watch" ? (reference?.reference.media_id ?? null) : null;
  const playable = useLoad(() => referenceVideoUrl(mediaId ?? ""), mediaId);
  const saving = adding.reference ? { ...adding.reference, loading: true } : null;
  const follows = saving ?? (reference ? savedReference(reference.reference, playable.status === "done" ? playable.value : null) : null);
  const voiceless = !items.some((item) => item.kind === "voice");

  return (
    <article aria-labelledby={renaming ? undefined : headingId} aria-label={renaming ? group.name : undefined} className={cn("flex min-w-0 flex-col gap-4 rounded-3xl bg-cloud p-4 sm:p-5", panel && "lg:col-span-2")}>
      <div className="flex min-h-9 items-center justify-between gap-3">
        {renaming ? (
          <GroupNameForm
            initial={group.name}
            submitLabel="Save"
            onCancel={() => setRenaming(false)}
            onSubmit={(name) => {
              setRenaming(false);
              if (name !== group.name) onRename(name);
            }}
          />
        ) : (
          <>
            <h2 id={headingId} className="min-w-0 scroll-mt-40 truncate text-base font-semibold text-ink">
              {group.name}
            </h2>
            <div className="flex shrink-0 items-center gap-1">
              <GroupVideoButton id={group.id} items={saved} />
              <DropdownMenu.Root modal={false}>
                <DropdownMenu.Trigger
                  aria-label={`Options for ${group.name}`}
                  className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-paper hover:text-ink focus-visible:bg-paper focus-visible:text-ink focus-visible:outline-none"
                >
                  <MoreHorizontal className="size-4" aria-hidden />
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-40 rounded-xl border border-hairline bg-paper p-1 text-ink shadow-card">
                    <DropdownMenu.Item onSelect={() => setRenaming(true)} className={ITEM}>
                      <Pencil className="size-4 text-ink-soft" aria-hidden />
                      Rename
                    </DropdownMenu.Item>
                    <DropdownMenu.Item onSelect={onFace} className={ITEM}>
                      <Plus className="size-4 text-ink-soft" aria-hidden />
                      Another face
                    </DropdownMenu.Item>
                    <DropdownMenu.Item onSelect={onDelete} className={`${ITEM} text-destructive`}>
                      <Trash2 className="size-4" aria-hidden />
                      Delete
                    </DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            </div>
          </>
        )}
      </div>
      <Tiles
        items={items}
        tile={tile}
        reference={
          follows ? (
            <ReferenceTile
              reference={follows}
              shared={reference?.shared ?? false}
              onWatch={() => setSheet(saving ? "add" : "watch")}
              onAnother={() => setSheet("add")}
              onTakeOff={() => onReferenceOff(reference?.shared ?? false)}
              onDelete={() => onReferenceDelete(reference?.shared ?? false)}
            />
          ) : null
        }
        add={
          <label className={ADD}>
            <Plus className="size-5" aria-hidden />
            Add
            <input
              type="file"
              multiple
              accept={KIND_META.environment.accept}
              className="sr-only"
              aria-label={`Add photos or videos to ${group.name}`}
              onChange={(event) => {
                onAdd([...(event.target.files ?? [])]);
                event.target.value = "";
              }}
            />
          </label>
        }
      />
      <ReferenceSheet open={sheet !== null} reference={sheet === "add" ? saving : follows} onLink={adding.addLink} onClose={() => setSheet(null)} />
      {adding.problem ? (
        <p role="alert" className="text-sm text-destructive">
          {adding.problem}
        </p>
      ) : null}
      {panel || (!voiceless && follows) ? null : (
        <div className="flex flex-wrap gap-2">
          {voiceless && onMyVoice ? (
            <button type="button" onClick={onMyVoice} className="btn btn-secondary btn-md">
              <Mic aria-hidden />
              Use my voice
            </button>
          ) : null}
          {voiceless ? (
            <button type="button" onClick={onVoice} className="btn btn-secondary btn-md">
              <Plus aria-hidden />
              Add a voice
            </button>
          ) : null}
          {!follows && onMyReference ? (
            <button type="button" onClick={onMyReference} className="btn btn-secondary btn-md">
              <Film aria-hidden />
              Use my reference
            </button>
          ) : null}
          {follows ? null : (
            <button type="button" onClick={() => setSheet("add")} className="btn btn-secondary btn-md">
              <Plus aria-hidden />
              Add a reference
            </button>
          )}
        </div>
      )}
      {panel}
      {noting ? (
        <GroupNotesForm name={group.name} initial={group.about} onSave={onNote} onClose={() => setNoting(false)} />
      ) : (
        <button
          type="button"
          onClick={() => setNoting(true)}
          aria-label={`Notes about ${group.name}`}
          className="cursor-text rounded-xl bg-paper px-4 py-3 text-left text-sm whitespace-pre-line text-ink focus-visible:outline-2 focus-visible:outline-primary"
        >
          {group.about || <span className="text-ink-soft">Add notes, like the price and what is nearby</span>}
        </button>
      )}
    </article>
  );
}

function GroupNameForm({
  initial = "",
  submitLabel,
  placeholder = "Name",
  onSubmit,
  onCancel,
}: {
  initial?: string;
  submitLabel: string;
  placeholder?: string;
  onSubmit: (name: string) => void | Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial);
  const [busy, setBusy] = useState(false);
  const clean = name.trim().replace(/\s+/g, " ");

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (clean === "" || busy) return;
        setBusy(true);
        await onSubmit(clean);
        setBusy(false);
      }}
      className="flex flex-1 flex-wrap items-center gap-2"
    >
      <input
        value={name}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") onCancel();
        }}
        maxLength={MAX_GROUP_NAME}
        autoFocus
        aria-label="Name"
        placeholder={placeholder}
        className="h-10 min-w-0 flex-1 rounded-xl border border-hairline bg-paper px-3 text-sm text-ink placeholder:text-ink-soft focus:outline-none focus:border-ink/30"
      />
      <button
        type="submit"
        disabled={clean === "" || busy}
        className="btn btn-primary btn-md"
      >
        {submitLabel}
      </button>
      <button type="button" onClick={onCancel} className="inline-flex h-9 cursor-pointer items-center rounded-full px-3 text-sm text-ink-soft hover:bg-cloud hover:text-ink">
        Cancel
      </button>
    </form>
  );
}
