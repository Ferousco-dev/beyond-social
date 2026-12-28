"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useState, type ReactNode } from "react";

import { Film, Mic, MoreHorizontal, Pencil, Plus, Trash2, X } from "@/components/icons";
import { EmptyScreen } from "@/components/ui/empty-art";
import { useIndustry } from "@/features/industry/industry-context";
import { ReferenceSheet } from "@/features/new-video/components/reference-sheet";
import { referenceVideoUrl } from "@/features/new-video/copy-actions";
import { savedReference, useReference } from "@/features/new-video/use-reference";
import { useLoad } from "@/lib/hooks/use-load";
import { useOnMount } from "@/lib/hooks/use-page-effects";
import { cn } from "@/lib/utils";

import { referenceOf, shelvesOf } from "../cards";
import { fixCard, rememberSwap, type Fix, type FixKind } from "../fix";
import { freeLabel } from "../labels";
import { fileProblem, KIND_META, MAX_GROUP_NAME, type AssetKind, type LibraryAsset, type LibraryGroup, type SavedReference } from "../types";
import { useAssetLibrary, type ShownAsset } from "../use-asset-library";
import { AddAssetPanel } from "./add-asset-panel";
import { AssetTile } from "./asset-tile";
import { FixBar } from "./fix-bar";
import { GroupNotesForm } from "./group-notes";
import { ConsentCheck } from "./consent-check";
import { GroupVideoButton } from "./group-video-start";
import { UNSORTED_ID } from "@/features/new-video/start-video";
import { ReferenceTile } from "./reference-tile";

const ADD = "flex size-24 shrink-0 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl bg-primary/10 text-[13px] font-semibold text-primary transition-colors hover:bg-primary/15 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
const ITEM = "flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-cloud";
const CARD = "flex min-w-0 flex-col gap-4 rounded-3xl bg-cloud p-4 sm:p-5";
const SECTION_TITLE = "scroll-mt-40 text-base font-semibold text-ink";
const PEOPLE = "people-heading";
const UNSORTED = "unsorted-heading";

/**
 * Everything saved, in two places. People holds every face and voice.
 * Properties holds one card each, with its photos, videos, reference and
 * notes. A photo no property holds is shown beside them until it is moved.
 */
export function AssetLibrary({ initial, initialGroups = [], fix = null, name = "" }: { initial: readonly LibraryAsset[]; initialGroups?: readonly LibraryGroup[]; /** The first name of whoever is signed in. */ name?: string; /** A file a video was refused for, to be changed here. */ fix?: Fix | null }) {
  const library = useAssetLibrary(initial, initialGroups);
  const { words } = useIndustry();
  const { groups, error, dismissError } = library;
  const [naming, setNaming] = useState(false);
  const [fixHome] = useState(() => (fix?.fix === "place" ? (fixCard(shelvesOf(initialGroups, initial).properties, fix)?.group.id ?? null) : null));
  const [instead, setInstead] = useState<string | null>(null);
  const [casting, setCasting] = useState<"face" | "voice" | null>(fix && fix.fix !== "place" ? fix.fix : null);
  useOnMount(() => {
    if (fix) document.getElementById(fixHome ? `group-${fixHome}` : fix.fix === "place" ? UNSORTED : PEOPLE)?.scrollIntoView({ block: "start" });
  });
  const [problem, setProblem] = useState<string | null>(null);

  const files = [...library.assets].reverse();
  const { people, properties, unsorted } = shelvesOf(groups, files);
  const awaiting = people.filter((file) => !file.pending && file.consent_at === null);
  const [ticked, setAgreed] = useState<boolean | null>(null);
  const agreed = awaiting.length === 0 && (ticked ?? people.length > 0);
  const setup = groups.find((group) => group.kind === "person");
  const homes = properties.map((property) => property.group);
  const labelsOf = (kind: AssetKind, except?: string): string[] => files.filter((file) => file.kind === kind && file.id !== except).map((file) => file.label);
  const replacement = instead ? files.find((file) => file.media_id === instead) : undefined;

  /** The new file takes the refused one's place when the video is tried again. */
  function swapped(kind: FixKind, mediaId: string | null, groupId: string | null = fixHome): void {
    if (!fix || !mediaId || kind !== fix.fix || groupId !== fixHome) return;
    rememberSwap(fix.project, fix.media, mediaId);
    setInstead(mediaId);
  }
  const shownError = problem ?? error;

  const tile = (file: ShownAsset): ReactNode => (
    <AssetTile
      key={file.id}
      asset={file}
      refused={fix !== null && !instead && file.media_id === fix.media}
      groups={file.kind === "face" || file.kind === "voice" ? [] : homes}
      onRelabel={(label) => void library.relabel(file, freeLabel(label, labelsOf(file.kind, file.id)))}
      onMove={(groupId) => void library.move(file, groupId)}
      onRemove={() => library.remove(file)}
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
      void library.add("environment", label, file, groupId).then((mediaId) => swapped("place", mediaId, groupId));
    }
  }

  return (
    <div className="flex flex-col gap-8" data-tour="assets-new-group">
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-3xl">Assets</h1>
          <button type="button" onClick={() => setNaming(true)} data-tour="assets-add" className="btn btn-primary btn-md">
            <Plus aria-hidden />
            Add {words.one}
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
      </div>

      <section aria-labelledby={PEOPLE} className="flex flex-col gap-3">
        <h2 id={PEOPLE} className={SECTION_TITLE}>
          People
        </h2>
        <div className={CARD}>
          <Tiles
            items={people}
            tile={tile}
            add={
              <button type="button" onClick={() => setCasting("face")} aria-label="Add a person" className={ADD}>
                <Plus className="size-5" aria-hidden />
                Add
              </button>
            }
          />
          {casting ? (
            <AddAssetPanel
              key={casting}
              initialKind={casting}
              lockKind
              name={name}
              initialGroupId={setup?.id ?? null}
              onClose={() => setCasting(null)}
              onPhoneSaved={() => {
                setCasting(null);
                void library.takePhoneVoice(setup?.id ?? null, agreed).then((mediaId) => swapped("voice", mediaId));
              }}
              onAdd={(kind, label, file, groupId) => {
                setCasting(null);
                void library.add(kind, freeLabel(label, labelsOf(kind)), file, groupId, agreed).then((mediaId) => {
                  if (kind === "face" || kind === "voice") swapped(kind, mediaId);
                });
              }}
            />
          ) : (
            <div className="flex flex-col items-start gap-3">
              <ConsentCheck
                checked={agreed}
                label="I have permission to use these"
                onChange={(next) => {
                  setAgreed(next);
                  if (next) for (const file of awaiting) void library.consent(file);
                }}
              />
              <button type="button" onClick={() => setCasting("voice")} className="btn btn-secondary btn-md">
                <Mic aria-hidden />
                Add a voice
              </button>
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="properties-heading" className="flex flex-col gap-3">
        <h2 id="properties-heading" className={SECTION_TITLE}>
          {words.many}
        </h2>
        {naming ? (
          <GroupNameForm
            initial={freeLabel(`${words.title} ${properties.length + 1}`, groups.map((group) => group.name))}
            submitLabel="Add"
            onCancel={() => setNaming(false)}
            onSubmit={async (name) => {
              if (await library.createGroup(name)) setNaming(false);
            }}
          />
        ) : null}
        {properties.length + unsorted.length > 0 ? (
          <div className="grid items-start gap-4 lg:grid-cols-2">
            {properties.map(({ group, items }) => (
              <GroupSection
                key={group.id}
                group={group}
                items={items}
                cast={people}
                tile={tile}
                onRename={(name) => void library.renameGroup(group, name)}
                onNote={(about) => void library.noteGroup(group, about)}
                reference={referenceOf(groups, group.id)}
                onReference={(reference) => library.saveReference(group.id, reference)}
                onReferenceOff={(shared) => void (shared ? library.shareReference(group, false) : library.removeReference(group))}
                onReferenceDelete={(shared) => void library.removeReference(shared && setup ? setup : group)}
                onMyReference={setup?.reference && !group.shared_reference ? () => void library.shareReference(group, true) : null}
                onDelete={() => library.removeGroup(group)}
                onAdd={(chosen) => addPlaces(group.id, chosen)}
              />
            ))}
            {unsorted.length > 0 ? (
              <article aria-labelledby={UNSORTED} className={CARD}>
                <div className="flex min-h-9 items-center justify-between gap-2">
                  <h3 id={UNSORTED} className={SECTION_TITLE}>
                    Not in a {words.one}
                  </h3>
                  <GroupVideoButton id={UNSORTED_ID} items={unsorted.filter((asset) => !asset.pending)} />
                </div>
                <Tiles items={unsorted} tile={tile} />
              </article>
            ) : null}
          </div>
        ) : naming ? null : (
          <EmptyScreen art="assets" title={`No ${words.one} yet`} body="Add one to make a video." />
        )}
      </section>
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

/** One property: its name, its photos and videos, the video it follows, and its notes. */
function GroupSection({
  group,
  items,
  cast,
  tile,
  onAdd,
  onRename,
  onNote,
  reference,
  onReference,
  onReferenceOff,
  onReferenceDelete,
  onMyReference,
  onDelete,
}: {
  group: LibraryGroup;
  items: readonly ShownAsset[];
  /** Everyone saved, who can be in a video of it. */
  cast: readonly ShownAsset[];
  tile: (asset: ShownAsset) => ReactNode;
  onAdd: (files: readonly File[]) => void;
  onRename: (name: string) => void;
  onNote: (about: string) => void;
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

  return (
    <article aria-labelledby={renaming ? undefined : headingId} aria-label={renaming ? group.name : undefined} className={CARD}>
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
            <h3 id={headingId} className={cn("min-w-0 truncate", SECTION_TITLE)}>
              {group.name}
            </h3>
            <div className="flex shrink-0 items-center gap-1">
              <GroupVideoButton id={group.id} items={[...cast, ...items].filter((asset) => !asset.pending)} />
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
      {follows ? null : (
        <div className="flex flex-wrap gap-2">
          {onMyReference ? (
            <button type="button" onClick={onMyReference} className="btn btn-secondary btn-md">
              <Film aria-hidden />
              Use my reference
            </button>
          ) : null}
          <button type="button" onClick={() => setSheet("add")} className="btn btn-secondary btn-md">
            <Plus aria-hidden />
            Add a reference
          </button>
        </div>
      )}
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
