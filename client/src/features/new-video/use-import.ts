"use client";

import { useRef, useState } from "react";

import { uploadGroupFile } from "@/features/asset-groups/upload";
import { consentLibraryAsset, createLibraryAsset, createLibraryGroup, deleteLibraryAsset, noteLibraryGroup, relabelLibraryAsset, renameLibraryGroup, saveLibraryReference } from "@/features/asset-library/actions";
import { freeLabel } from "@/features/asset-library/labels";
import { fileProblem, type LibraryAsset, type LibraryGroup } from "@/features/asset-library/types";
import { invalidateLibrary, readyLibrary } from "@/features/asset-library/use-library";
import { useIndustry } from "@/features/industry/industry-context";
import { MAX_FILES, propertyProblem, type HomeKind } from "@/features/onboarding/setup";
import { inTurns } from "@/lib/in-turns";

import { type BoxReference } from "./start-video";
import { useReference } from "./use-reference";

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
  const { words } = useIndustry();
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [files, setFiles] = useState<readonly ImportedFile[]>([]);
  const [sending, setSending] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [voice, setVoice] = useState<LibraryAsset | null>(null);
  const [face, setFace] = useState<LibraryAsset | null>(null);
  const [facePreview, setFacePreview] = useState<string | null>(null);
  const group = useRef<Promise<LibraryGroup | null> | null>(null);
  const labels = useRef<string[]>([]);
  const typed = useRef(new Map<string, string>());
  const wanted = useRef<BoxReference | null>(null);
  const closed = useRef(false);
  const following = useReference((reference) => {
    wanted.current = reference;
    if (closed.current) void keepReference();
  });
  const busy = sending > 0 || (following.reference?.loading ?? false);

  /** A fresh asset each time the sheet opens, unless files are still going into the last one. */
  function begin(): void {
    setProblem(null);
    closed.current = false;
    if (busy) return;
    wanted.current = null;
    following.clear();
    for (const file of files) URL.revokeObjectURL(file.url);
    group.current = null;
    typed.current.clear();
    labels.current = taken.assets.filter((asset) => asset.kind === "environment").map((asset) => asset.label);
    const homes = taken.groups.filter((other) => other.kind !== "person").length;
    setName(freeLabel(`${words.title} ${homes + 1}`, taken.groups.map((other) => other.name)));
    setAbout("");
    setFiles([]);
    setVoice(null);
    setFace(null);
    if (facePreview) URL.revokeObjectURL(facePreview);
    setFacePreview(null);
  }

  /** A photo of the person added here is theirs too, so it is saved with them and not in the new asset. */
  async function addFace(file: File): Promise<void> {
    setProblem(null);
    const refused = fileProblem("face", file);
    if (refused) return setProblem(refused);
    setSending((count) => count + 1);
    try {
      const uploaded = await uploadGroupFile(file);
      if (uploaded.status !== "ok") return setProblem(uploaded.message);
      const mine = taken.groups.find((other) => other.kind === "person");
      const called = freeLabel(mine?.name || "Photo", taken.assets.filter((asset) => asset.kind === "face").map((asset) => asset.label));
      const made = await createLibraryAsset({ kind: "face", label: called, mediaId: uploaded.mediaId, ...(mine ? { groupId: mine.id } : {}) });
      if (made.status !== "ok") return setProblem(messageOf(made));
      setFace(made.asset);
      if (facePreview) URL.revokeObjectURL(facePreview);
      setFacePreview(URL.createObjectURL(file));
      invalidateLibrary();
    } catch {
      setProblem("The upload did not finish. Check your connection and try again.");
    } finally {
      setSending((count) => count - 1);
    }
  }

  /** A saved photo or voice was picked, so the one added here steps aside. It stays in Assets. */
  function leave(kind: "face" | "voice"): void {
    setProblem(null);
    if (kind === "voice") return setVoice(null);
    setFace(null);
    if (facePreview) URL.revokeObjectURL(facePreview);
    setFacePreview(null);
  }

  /** The photo goes in the video only once the person in it has agreed to it. */
  async function agreeFace(): Promise<void> {
    if (!face) return;
    setProblem(null);
    const agreed = await consentLibraryAsset(face.id);
    if (agreed.status !== "ok") return setProblem(messageOf(agreed));
    setFace(agreed.asset);
    invalidateLibrary();
    onSaved(agreed.asset);
  }

  /** A voice added here is the person's, so it is saved with them and not in the new asset. */
  async function addVoice(label: string, file: File): Promise<void> {
    setProblem(null);
    setSending((count) => count + 1);
    try {
      const uploaded = await uploadGroupFile(file);
      if (uploaded.status !== "ok") return setProblem(uploaded.message);
      const mine = taken.groups.find((other) => other.kind === "person");
      const called = freeLabel(label.trim() || "Voice", taken.assets.filter((asset) => asset.kind === "voice").map((asset) => asset.label));
      const made = await createLibraryAsset({ kind: "voice", label: called, mediaId: uploaded.mediaId, ...(mine ? { groupId: mine.id } : {}) });
      if (made.status !== "ok") return setProblem(messageOf(made));
      setVoice(made.asset);
      invalidateLibrary();
    } catch {
      setProblem("The upload did not finish. Check your connection and try again.");
    } finally {
      setSending((count) => count - 1);
    }
  }

  /** A voice recorded on a phone is saved there, so the newest one is looked up. */
  async function takePhoneVoice(): Promise<void> {
    invalidateLibrary();
    const now = await readyLibrary();
    if (now.status !== "ready") return;
    const fresh = now.assets.filter((asset) => asset.kind === "voice" && !taken.assets.some((known) => known.id === asset.id)).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    if (!fresh) return;
    setVoice(fresh);
    if (fresh.consent_at !== null) onSaved(fresh);
  }

  /** The voice goes in the video only once its owner has agreed to it. */
  async function agreeVoice(): Promise<void> {
    if (!voice) return;
    setProblem(null);
    const agreed = await consentLibraryAsset(voice.id);
    if (agreed.status !== "ok") return setProblem(messageOf(agreed));
    setVoice(agreed.asset);
    invalidateLibrary();
    onSaved(agreed.asset);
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

  const shared = taken.groups.some((other) => other.kind === "person" && other.reference !== null);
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
    const missing = propertyProblem({ one: words.one, name, about, photos: filesOf("photo").length, unnamed });
    setProblem(missing?.message ?? null);
    return missing === null;
  }

  /** Saves the reference on the new asset. Like the asset itself, it is only kept once there is a file. */
  async function keepReference(): Promise<void> {
    const reference = wanted.current;
    if (!reference || !group.current) return;
    wanted.current = null;
    setSending((count) => count + 1);
    try {
      const home = await group.current;
      if (!home) return;
      const { key, url, mediaId } = reference;
      const kept = await saveLibraryReference({ id: home.id, url, key, ...(mediaId ? { mediaId } : {}) });
      if (kept.status !== "ok") setProblem(messageOf(kept));
      invalidateLibrary();
    } catch {
      setProblem("The reference video did not save. Add it again.");
    } finally {
      setSending((count) => count - 1);
    }
  }

  function removeReference(): void {
    wanted.current = null;
    following.clear();
  }

  /** Saves the names, the notes and the reference when the sheet closes. */
  async function keep(): Promise<void> {
    closed.current = true;
    await Promise.all([keepNames(), keepReference()]);
  }

  async function keepNames(): Promise<void> {
    const home = await group.current;
    if (!home) return;
    const called = name.trim();
    const jobs: Promise<{ readonly status: string; readonly message?: string }>[] = [];
    const renamed = new Map<string, string>();
    if (called !== "" && called !== home.name) jobs.push(renameLibraryGroup(home.id, called));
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
    group.current = Promise.resolve({ ...home, name: called || home.name, about: about.trim() });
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

  return { voice, addVoice, takePhoneVoice, agreeVoice, face, facePreview, addFace, agreeFace, leave, name, setName, about, setAbout, filesOf, sending: busy, problem, begin, add, type, keep, complete, remove, reference: following.reference, referenceProblem: following.problem, addReference: following.addLink, removeReference, shared };
}
