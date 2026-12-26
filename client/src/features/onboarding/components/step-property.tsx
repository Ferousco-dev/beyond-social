"use client";

import { useRef, useState, type ReactNode } from "react";

import { Spinner } from "@/components/ui/spinner";
import { uploadGroupFile } from "@/features/asset-groups/upload";
import { deleteLibraryAsset } from "@/features/asset-library/actions";
import { AuthHeader } from "@/features/auth/components/auth-header";
import { TextField } from "@/features/auth/components/text-field";
import { ReferenceField } from "@/features/new-video/components/reference-field";

import { addHomeFiles, finishSetup, getSetup, nameFile, saveHome } from "../actions";
import { FILES_AT_ONCE, givenName, groupsOf, MAX_FILES, propertyProblem, type HomeFile, type HomeKind, type Setup } from "../setup";
import { useSetupReference } from "../use-setup-reference";
import { HomeFiles, type Waiting } from "./home-files";
import { FieldError, SetupProgress } from "./setup-parts";

const UNREACHABLE = "We could not save that. Check your connection and try again.";
const FIRST_NAME = "My property";

export function StepProperty({
  setup,
  onSaved,
  onBack,
  onNext,
}: {
  readonly setup: Setup;
  readonly onSaved: (setup: Setup) => void;
  readonly onBack: () => void;
  readonly onNext: () => void;
}): ReactNode {
  const [name, setName] = useState(setup.home_name);
  const [about, setAbout] = useState(setup.about);
  const [waiting, setWaiting] = useState<readonly Waiting[]>([]);
  const [problem, setProblem] = useState<{ readonly field: "name" | HomeKind | "about" | "form"; readonly message: string } | null>(null);
  const [names, setNames] = useState<Readonly<Record<string, string>>>({});
  const [saving, setSaving] = useState(false);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const following = useSetupReference();
  const busy = waiting.length > 0 || following.busy;

  const says = (field: string): string | undefined => (problem?.field === field ? problem.message : undefined);

  const filesOf = (kind: HomeKind): readonly HomeFile[] => (kind === "photo" ? setup.photos : setup.videos);
  const nameOf = (file: HomeFile): string => (names[file.id] ?? givenName(file.label)).trim();
  const unnamed = (["photo", "video"] as const).find((kind) => filesOf(kind).some((file) => nameOf(file) === ""));

  /** Files need a property to belong to, so the first one saves it under whatever name is there. */
  async function keepProperty(kind: HomeKind): Promise<boolean> {
    const called = name.trim() || FIRST_NAME;
    if (name.trim() === "") setName(called);
    const saved = await saveHome({ name: called, about });
    if (saved.ok) onSaved(saved.setup);
    else setProblem({ field: kind, message: saved.message });
    return saved.ok;
  }

  async function sendFiles(kind: HomeKind, files: readonly File[], shown: readonly Waiting[]): Promise<void> {
    try {
      if (!(await keepProperty(kind))) return;
      for (const group of groupsOf(files, kind === "video" ? 1 : FILES_AT_ONCE)) {
        const uploads = await Promise.all(group.map(uploadGroupFile));
        const mediaIds = uploads.flatMap((upload) => (upload.status === "ok" ? [upload.mediaId] : []));
        const failed = uploads.find((upload) => upload.status === "error");
        if (failed?.status === "error") setProblem({ field: kind, message: failed.message });
        if (mediaIds.length === 0) continue;
        const saved = await addHomeFiles({ kind, mediaIds });
        if (saved.ok) onSaved(saved.setup);
        else setProblem({ field: kind, message: saved.message });
      }
    } catch {
      setProblem({ field: kind, message: UNREACHABLE });
    } finally {
      const gone = new Set(shown.map((item) => item.key));
      setWaiting((current) => current.filter((item) => !gone.has(item.key)));
      shown.forEach((item) => URL.revokeObjectURL(item.url));
    }
  }

  function chooseFiles(kind: HomeKind, chosen: readonly File[]): void {
    const room = MAX_FILES[kind] - filesOf(kind).length - waiting.filter((item) => item.kind === kind).length;
    const files = chosen.slice(0, Math.max(room, 0));
    if (files.length === 0) return;
    setProblem(null);
    const shown = files.map((file) => ({ key: crypto.randomUUID(), url: URL.createObjectURL(file), kind }));
    setWaiting((current) => [...current, ...shown]);
    queue.current = queue.current.then(() => sendFiles(kind, files, shown));
  }

  /** Saves one typed name. The server may add a number when two files share it. */
  async function saveName(file: HomeFile, typed: string): Promise<string | null> {
    try {
      const saved = await nameFile({ id: file.id, name: typed });
      if (!saved.ok) return saved.message;
      onSaved(saved.setup);
      setNames(({ [file.id]: current, ...rest }) => (current === undefined || current.trim() === typed ? rest : { ...rest, [file.id]: current }));
      return null;
    } catch {
      return UNREACHABLE;
    }
  }

  function queueName(file: HomeFile): void {
    const typed = nameOf(file);
    if (typed === "" || typed === file.label) return;
    queue.current = queue.current.then(async () => {
      const message = await saveName(file, typed);
      if (message) setProblem({ field: "form", message });
    });
  }

  async function removeFile(kind: HomeKind, id: string): Promise<void> {
    onSaved({ ...setup, photos: setup.photos.filter((file) => file.id !== id), videos: setup.videos.filter((file) => file.id !== id) });
    try {
      const gone = await deleteLibraryAsset(id);
      if (gone.status === "error") setProblem({ field: kind, message: gone.message });
      const now = await getSetup();
      if (now.ok) onSaved(now.setup);
    } catch {
      setProblem({ field: kind, message: UNREACHABLE });
      onSaved(setup);
    }
  }

  async function submit(): Promise<void> {
    const found = propertyProblem({ name, about, photos: setup.photos.length, unnamed });
    setProblem(found);
    if (found) return;
    setSaving(true);
    try {
      await queue.current;
      for (const file of [...setup.photos, ...setup.videos]) {
        const typed = nameOf(file);
        const message = file.id in names && typed !== file.label ? await saveName(file, typed) : null;
        if (message) return setProblem({ field: "form", message });
      }
      const home = await saveHome({ name, about });
      if (!home.ok) return setProblem({ field: "form", message: home.message });
      const finished = await finishSetup();
      if (!finished.ok) return setProblem({ field: "form", message: finished.message });
      onSaved(finished.setup);
      onNext();
    } catch {
      setProblem({ field: "form", message: UNREACHABLE });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <SetupProgress at={3} />
      <AuthHeader title="Add your property" subtitle="Your videos show these rooms, exactly as they are." />
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <TextField id="property" label="Property name" maxLength={40} placeholder="YX home" value={name} error={says("name")} onChange={(event) => setName(event.target.value)} />

        {(["photo", "video"] as const).map((kind) => (
          <HomeFiles
            key={kind}
            kind={kind}
            files={filesOf(kind)}
            waiting={waiting.filter((item) => item.kind === kind)}
            names={names}
            error={says(kind)}
            onType={(id, typed) => setNames((current) => ({ ...current, [id]: typed }))}
            onNamed={(file) => queueName(file)}
            onAdd={(files) => chooseFiles(kind, files)}
            onRemove={(file) => void removeFile(kind, file.id)}
          />
        ))}

        <fieldset className="min-w-0">
          <legend className="bs-legend">
            Reference video <span>(a video to copy the style of)</span>
          </legend>
          <ReferenceField reference={following.reference} problem={following.problem} onLink={following.addLink} onRemove={() => void following.remove()} />
        </fieldset>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="about">Notes about this property</label>
          <textarea id="about" rows={3} maxLength={500} placeholder="4 rooms, high floor, 5 minutes to Yew Tee MRT, $780k" value={about} aria-invalid={says("about") ? true : undefined} onChange={(event) => setAbout(event.target.value)} />
          <FieldError>{says("about")}</FieldError>
        </div>

        <FieldError>{says("form")}</FieldError>
        <button type="submit" disabled={saving || busy} aria-busy={saving || busy} className="bs-setup-next">
          {saving || busy ? <Spinner className="size-4" /> : null}
          {saving ? "Saving" : busy ? "Adding your files" : "Finish"}
        </button>
        <button type="button" className="bs-onb-back" disabled={saving} onClick={onBack}>
          Back
        </button>
      </form>
    </>
  );
}
