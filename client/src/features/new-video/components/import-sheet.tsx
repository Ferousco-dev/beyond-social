"use client";

import { useState, type ReactNode } from "react";

import { Plus, X } from "@/components/icons";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { MAX_GROUP_NAME, MAX_GROUP_NOTES, type LibraryAsset } from "@/features/asset-library/types";
import { PHOTO_TYPES, VIDEO_TYPES } from "@/features/onboarding/components/setup-parts";
import { MAX_FILES, type HomeKind } from "@/features/onboarding/setup";
import { cn } from "@/lib/utils";

import { type useImport } from "../use-import";
import { OptionSheet } from "./option-sheet";
import { PickedMedia } from "./picked-media";
import { PlayVoice } from "./play-voice";
import { type ShownReference } from "../use-reference";
import { ReferenceField } from "./reference-field";
import { VoiceStep } from "./voice-step";
import { ConsentCheck } from "@/features/asset-library/components/consent-check";

type Work = ReturnType<typeof useImport>;

const WORDS = {
  photo: { title: "Photos, 3 or more", add: "Add photos", accept: PHOTO_TYPES },
  video: { title: "Videos, if you have any", add: "Add videos", accept: VIDEO_TYPES },
} as const;

const TITLE = "text-sm font-semibold text-ink";

const ROW = "flex h-16 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed border-ink/20 text-sm font-medium text-ink transition-colors hover:bg-cloud focus-visible:border-primary focus-visible:outline-none";

/** A new asset, asked for the same things setup asks of a property, and the voice that speaks over it. Each file saves as soon as it is added. */
export function ImportSheet({ open, work, reference, referenceProblem, onLink, onRemoveReference, voice, face, faces, voices, name, onPick, onClose }: { open: boolean; work: Work; /** The video this one follows. It stays with the video and is never saved on the asset. */ reference: ShownReference | null; referenceProblem: string | null; onLink: (url: string) => string | null; onRemoveReference: () => void; /** The first name of whoever is signed in. */ name: string; /** The voice already in the video. */ voice: LibraryAsset | null; /** The photo of the person already in the video. */ face: LibraryAsset | null; /** Every photo of a person saved in Assets. */ faces: readonly LibraryAsset[]; /** Every voice saved in Assets. */ voices: readonly LibraryAsset[]; /** Puts a saved photo or voice in the video. */ onPick: (asset: LibraryAsset) => void; onClose: () => void }): ReactNode {
  const [voicing, setVoicing] = useState(false);
  const [unticked, setUnticked] = useState(false);
  const heard = work.voice ?? voice;
  const waiting = work.voice !== null && work.voice.consent_at === null;
  const seen = work.face ?? face;
  const unagreed = work.face !== null && work.face.consent_at === null;
  const picture = work.facePreview ?? seen?.url ?? "";

  function pick(asset: LibraryAsset): void {
    setUnticked(false);
    work.leave(asset.kind === "voice" ? "voice" : "face");
    onPick(asset);
  }

  function close(): void {
    setVoicing(false);
    void work.keep();
    onClose();
  }

  return (
    <OptionSheet open={open} title={voicing ? "Your voice" : "Import your own"} onClose={close}>
      {voicing ? (
        <VoiceStep
          name={name}
          onBack={() => setVoicing(false)}
          onPhoneSaved={() => {
            setVoicing(false);
            void work.takePhoneVoice();
          }}
          onVoice={(label, file) => {
            setVoicing(false);
            void work.addVoice(label, file);
          }}
        />
      ) : null}
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (waiting || unagreed) {
            setUnticked(true);
            return;
          }
          if (work.complete()) close();
        }}
        className={voicing ? "hidden" : "flex flex-col gap-5"}
      >
        <label className="flex flex-col gap-2">
          <span className={TITLE}>Name</span>
          <Input value={work.name} maxLength={MAX_GROUP_NAME} onChange={(event) => work.setName(event.target.value)} onFocus={(event) => event.target.select()} />
        </label>
        <Files kind="photo" work={work} />
        <Files kind="video" work={work} />
        <fieldset className="min-w-0">
          <legend className={cn(TITLE, "mb-2")}>Your photo</legend>
          {faces.length > 0 && !unagreed ? (
            <ul className="flex flex-wrap gap-3">
              {faces.map((saved) => (
                <li key={saved.id} className="w-16">
                  <button type="button" aria-pressed={saved.id === seen?.id} onClick={() => pick(saved)} className="group/face block w-full cursor-pointer rounded-2xl text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                    <span className="relative block aspect-square overflow-hidden rounded-full bg-cloud ring-offset-2 ring-offset-paper group-aria-pressed/face:ring-2 group-aria-pressed/face:ring-primary">
                      <PickedMedia asset={saved} />
                    </span>
                    <span className="mt-1.5 block truncate text-[13px] font-medium text-ink">{saved.label}</span>
                  </button>
                </li>
              ))}
              <li className="w-16">
                <label className="block cursor-pointer text-center text-[13px] font-medium text-ink">
                  <span className="grid aspect-square place-items-center rounded-full border-[1.5px] border-dashed border-ink/20 transition-colors hover:bg-cloud">
                    <Plus className="size-5" aria-hidden />
                  </span>
                  <span className="mt-1.5 block">Add</span>
                  <FaceInput label="Add your photo" onFile={(file) => void work.addFace(file)} />
                </label>
              </li>
            </ul>
          ) : seen ? (
            <div className="flex h-16 items-center gap-3 rounded-2xl bg-cloud pl-2 pr-2">
              {picture ? <img src={picture} alt="" className="size-12 shrink-0 rounded-full object-cover" /> : <span className="size-12 shrink-0 rounded-full bg-hairline" />}
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{seen.label}</span>
              {unagreed ? <ConsentCheck checked={false} label="I have permission to use this" onChange={() => void work.agreeFace()} className="shrink-0 self-center" /> : null}
              <label className="btn btn-ghost btn-sm cursor-pointer focus-within:bg-cloud">
                Change
                <FaceInput label="Change your photo" onFile={(file) => void work.addFace(file)} />
              </label>
            </div>
          ) : (
            <label className={ROW}>
              <Plus className="size-5" aria-hidden />
              Add your photo
              <FaceInput label="Add your photo" onFile={(file) => void work.addFace(file)} />
            </label>
          )}
          {seen && unagreed && unticked ? (
            <p role="alert" className="text-sm text-destructive">
              Tick the box to use this photo.
            </p>
          ) : null}
        </fieldset>
        <fieldset className="min-w-0">
          <legend className={cn(TITLE, "mb-2")}>Voice</legend>
          {voices.length > 0 && !waiting ? (
            <ul className="flex flex-col gap-2">
              {voices.map((saved) => (
                <li key={saved.id} data-picked={saved.id === heard?.id} className="flex h-14 items-center gap-1 rounded-2xl border-[1.5px] border-transparent bg-cloud pl-1.5 pr-2 data-[picked=true]:border-primary">
                  <PlayVoice asset={saved} />
                  <button type="button" aria-pressed={saved.id === heard?.id} onClick={() => pick(saved)} className="h-full min-w-0 flex-1 cursor-pointer truncate rounded-xl text-left text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-primary">
                    {saved.label}
                  </button>
                </li>
              ))}
              <li>
                <button type="button" onClick={() => setVoicing(true)} className={cn(ROW, "h-14")}>
                  <Plus className="size-5" aria-hidden />
                  Add a voice
                </button>
              </li>
            </ul>
          ) : heard ? (
            <div className="flex h-16 items-center gap-2 rounded-2xl bg-cloud pl-1.5 pr-2">
              <PlayVoice asset={heard} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{heard.label}</span>
              {waiting ? (
                <ConsentCheck checked={false} label="I have permission to use this" onChange={() => void work.agreeVoice()} className="shrink-0 self-center" />
              ) : null}
              <button type="button" onClick={() => setVoicing(true)} className="btn btn-ghost btn-sm">
                Change
              </button>
            </div>
          ) : null}
          {heard && waiting && unticked ? (
            <p role="alert" className="text-sm text-destructive">
              Tick the box to use this voice.
            </p>
          ) : null}
          {heard || voices.length > 0 ? null : (
            <button type="button" onClick={() => setVoicing(true)} className={ROW}>
              <Plus className="size-5" aria-hidden />
              Add a voice
            </button>
          )}
        </fieldset>
        <fieldset className="min-w-0">
          <legend className={cn(TITLE, "mb-2")}>Reference video</legend>
          <ReferenceField reference={reference} problem={referenceProblem} onLink={onLink} onRemove={onRemoveReference} />
        </fieldset>
        <label className="flex flex-col gap-2">
          <span className={TITLE}>Notes</span>
          <Textarea placeholder="3 bedrooms, near the station, $1.2M" rows={2} maxLength={MAX_GROUP_NOTES} value={work.about} onChange={(event) => work.setAbout(event.target.value)} />
        </label>
        <div className="flex items-center justify-end gap-4">
          {work.problem ? (
            <p role="alert" className="mr-auto text-sm text-destructive">
              {work.problem}
            </p>
          ) : null}
          <button type="submit" disabled={work.sending} aria-busy={work.sending} className="btn btn-primary btn-md shrink-0">
            {work.sending ? <Spinner className="size-4" /> : null}
            {work.sending ? "Uploading" : "Done"}
          </button>
        </div>
      </form>
    </OptionSheet>
  );
}

/** Picks one picture of the person: a JPG or PNG, the same as setup takes. */
function FaceInput({ label, onFile }: { label: string; onFile: (file: File) => void }): ReactNode {
  return (
    <input
      type="file"
      aria-label={label}
      accept="image/jpeg,image/png"
      className="sr-only"
      onChange={(event) => {
        const file = event.target.files?.[0];
        if (file) onFile(file);
        event.target.value = "";
      }}
    />
  );
}

function Files({ kind, work }: { kind: HomeKind; work: Work }): ReactNode {
  const [over, setOver] = useState(false);
  const words = WORDS[kind];
  const files = work.filesOf(kind);
  const empty = files.length === 0;
  return (
    <fieldset className="min-w-0">
      <legend className={cn(TITLE, "mb-2")}>{words.title}</legend>
      <ul
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          work.add(kind, [...event.dataTransfer.files]);
        }}
        className="grid grid-cols-3 gap-3 sm:grid-cols-4"
      >
        {files.map((file, index) => {
          const called = file.name.trim() || `${kind} ${index + 1}`;
          return (
            <li key={file.key} aria-busy={file.saved === null} className="animate-in fade-in-0 zoom-in-95 slide-in-from-top-4 duration-300 motion-reduce:animate-none">
              <span className="relative block aspect-square overflow-hidden rounded-2xl bg-cloud">
                {file.video ? <video src={`${file.url}#t=0.1`} muted playsInline preload="metadata" className="size-full object-cover" /> : <img src={file.url} alt="" className="size-full object-cover" />}
                {file.saved ? (
                  <button type="button" onClick={() => void work.remove(file)} aria-label={`Delete ${called}`} className="absolute right-1.5 top-1.5 grid size-7 cursor-pointer place-items-center rounded-full bg-black/60 text-white focus-visible:outline-2 focus-visible:outline-primary">
                    <X className="size-3.5" aria-hidden />
                  </button>
                ) : (
                  <span className="absolute inset-0 grid place-items-center bg-black/40 text-white">
                    <Spinner className="size-5" />
                  </span>
                )}
              </span>
              <input
                aria-label={`Name of ${called}`}
                placeholder="Name it"
                maxLength={40}
                value={file.name}
                onChange={(event) => work.type(file.key, event.target.value)}
                className="mt-1.5 h-8 w-full rounded-lg border border-hairline bg-transparent px-2 text-center text-[13px] font-medium text-ink placeholder:text-ink-soft focus:border-ink/30 focus:outline-none"
              />
            </li>
          );
        })}
        {files.length < MAX_FILES[kind] ? (
          <li className={cn(empty && "col-span-full")}>
            <label
              className={cn(
                "flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed text-sm font-medium text-ink transition-colors hover:bg-cloud focus-within:border-primary",
                empty ? (kind === "photo" ? "h-28" : "h-16") : "aspect-square flex-col",
                over ? "border-primary bg-primary/10" : "border-ink/20",
              )}
            >
              <Plus className="size-5" aria-hidden />
              {empty ? words.add : "Add"}
              <input
                type="file"
                multiple
                aria-label={words.add}
                accept={words.accept}
                className="sr-only"
                onChange={(event) => {
                  work.add(kind, [...(event.target.files ?? [])]);
                  event.target.value = "";
                }}
              />
            </label>
          </li>
        ) : null}
      </ul>
    </fieldset>
  );
}
