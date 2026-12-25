"use client";

import { useRef, useState } from "react";

import { uploadGroupFile } from "@/features/asset-groups/upload";
import { createLibraryAsset, createLibraryGroup, deleteLibraryAsset, noteLibraryGroup, relabelLibraryAsset, renameLibraryGroup } from "@/features/asset-library/actions";
import { freeLabel } from "@/features/asset-library/labels";
import { fileProblem, type LibraryAsset, type LibraryGroup } from "@/features/asset-library/types";
import { invalidateLibrary } from "@/features/asset-library/use-library";
import { MAX_FILES, propertyProblem, type HomeKind } from "@/features/onboarding/setup";
import { inTurns } from "@/lib/in-turns";

const AT_ONCE = 3;
const NO_SERVICE = "The service is not available right now. Try again in a few minutes.";

export interface ImportedFile {
  readonly key: string;
  readonly url: string;
  readonly video: boolean;
  readonly name: string;
  readonly saved: LibraryAsset | null;
}

const messageOf = (result: { readonly status: string; readonly message?: string }): string => result.message ?? NO_SERVICE;

/**
 * A new asset made from the person's own files. It is only created once there
 * is a file to put in it, so opening and closing the sheet leaves nothing behind.
 */
export function useImport(taken: { readonly assets: readonly LibraryAsset[]; readonly groups: readonly LibraryGroup[] }, onSaved: (asset: LibraryAsset) => void, onRemoved: (id: string) => void) {
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [files, setFiles] = useState<readonly ImportedFile[]>([]);
  const [sending, setSending] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const group = useRef<Promise<LibraryGroup | null> | null>(null);
  const labels = useRef<string[]>([]);
  const typed = useRef(new Map<string, string>());

  /** A fresh asset each time the sheet opens, unless files are still going into the last one. */
  function begin(): void {
    setProblem(null);
    if (sending > 0) return;
    for (const file of files) URL.revokeObjectURL(file.url);
    group.current = null;
    typed.current.clear();
    labels.current = taken.assets.filter((asset) => asset.kind === "environment").map((asset) => asset.label);
    const homes = taken.groups.filter((other) => other.kind !== "person").length;
    setName(freeLabel(`Asset ${homes + 1}`, taken.groups.map((other) => other.name)));
    setAbout("");
    setFiles([]);
  }

  async function makeGroup(): Promise<LibraryGroup | null> {
    const wanted = name.trim() || "Asset";
    const made = await createLibraryGroup(freeLabel(wanted, taken.groups.map((other) => other.name)));
    if (made.status === "ok") return made.group;
    group.current = null;
    setProblem(messageOf(made));
    return null;
  }

  async function send(key: string, file: File, label: string): Promise<void> {
    const drop = (why: string | null): void => {
      if (why) setProblem(why);
      setFiles((current) => current.filter((other) => other.key !== key));
    };
    try {
      group.current ??= makeGroup();
      const home = await group.current;
      if (!home) return drop(null);
      const uploaded = await uploadGroupFile(file);
      if (uploaded.status !== "ok") return drop(uploaded.message);
      const called = typed.current.get(key)?.trim();
      const kept = called ? freeLabel(called, labels.current) : label;
      labels.current.push(kept);
      const made = await createLibraryAsset({ kind: "environment", label: kept, mediaId: uploaded.mediaId, groupId: home.id });
      if (made.status !== "ok") return drop(messageOf(made));
      setFiles((current) => current.map((other) => (other.key === key ? { ...other, saved: made.asset } : other)));
      invalidateLibrary();
      onSaved(made.asset);
    } catch {
      drop("The upload did not finish. Check your connection and try again.");
    } finally {
      setSending((count) => count - 1);
    }
  }

  const filesOf = (kind: HomeKind): readonly ImportedFile[] => files.filter((file) => file.video === (kind === "video"));

  function add(kind: HomeKind, dropped: readonly File[]): void {
    setProblem(null);
    const chosen = dropped.filter((file) => file.type.startsWith("video/") === (kind === "video"));
    if (chosen.length < dropped.length) setProblem(`Only ${kind}s go here.`);
    const room = MAX_FILES[kind] - filesOf(kind).length;
    if (chosen.length > room) setProblem(`An asset holds up to ${MAX_FILES[kind]} ${kind}s.`);
    const accepted = chosen.slice(0, Math.max(room, 0)).flatMap((file) => {
      const refused = fileProblem("environment", file);
      if (refused) {
        setProblem(refused);
        return [];
      }
      const video = file.type.startsWith("video/");
      const label = freeLabel(video ? "Video" : "Photo", labels.current);
      labels.current.push(label);
      return [{ key: crypto.randomUUID(), file, video, label }];
    });
    if (accepted.length === 0) return;
    setFiles((current) => [...current, ...accepted.map(({ key, file, video }) => ({ key, url: URL.createObjectURL(file), video, name: "", saved: null }))]);
    setSending((count) => count + accepted.length);
    void inTurns(accepted, AT_ONCE, ({ key, file, label }) => send(key, file, label));
  }

  function type(key: string, next: string): void {
    typed.current.set(key, next);
    setFiles((current) => current.map((file) => (file.key === key ? { ...file, name: next } : file)));
  }

  /** Whether the asset has all that setup asks of a property. Says what is missing when it does not. */
  function complete(): boolean {
    const unnamed = (["photo", "video"] as const).find((kind) => filesOf(kind).some((file) => file.name.trim() === ""));
    const missing = propertyProblem({ name, about, photos: filesOf("photo").length, unnamed });
    setProblem(missing?.message ?? null);
    return missing === null;
  }

  /** Saves the names and notes when the sheet closes. */
  async function keepNames(): Promise<void> {
    const home = await group.current;
    if (!home) return;
    const wanted = name.trim();
    const jobs: Promise<{ readonly status: string; readonly message?: string }>[] = [];
    const renamed = new Map<string, string>();
    if (wanted !== "" && wanted !== home.name) jobs.push(renameLibraryGroup(home.id, wanted));
    if (about.trim() !== home.about) jobs.push(noteLibraryGroup(home.id, about.trim()));
    for (const file of files) {
      const label = file.name.trim();
      if (file.saved && label !== "" && label !== file.saved.label) {
        const free = freeLabel(label, labels.current);
        labels.current.push(free);
        renamed.set(file.key, free);
        jobs.push(relabelLibraryAsset(file.saved.id, free));
      }
    }
    if (jobs.length === 0) return;
    group.current = Promise.resolve({ ...home, name: wanted || home.name, about: about.trim() });
    setFiles((current) => current.map((file) => (file.saved && renamed.has(file.key) ? { ...file, name: renamed.get(file.key) ?? file.name, saved: { ...file.saved, label: renamed.get(file.key) ?? file.saved.label } } : file)));
    const failed = (await Promise.all(jobs)).find((result) => result.status !== "ok");
    if (failed) setProblem(messageOf(failed));
    invalidateLibrary();
  }

  async function remove(file: ImportedFile): Promise<void> {
    if (!file.saved) return;
    setFiles((current) => current.filter((other) => other.key !== file.key));
    onRemoved(file.saved.id);
    const gone = await deleteLibraryAsset(file.saved.id);
    if (gone.status !== "ok") {
      setProblem(messageOf(gone));
      setFiles((current) => [...current, file]);
      return;
    }
    URL.revokeObjectURL(file.url);
    invalidateLibrary();
  }

  return { name, setName, about, setAbout, filesOf, sending: sending > 0, problem, begin, add, type, keepNames, complete, remove };
}
