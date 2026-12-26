"use client";

import { useState } from "react";

import { readLibrary, removeLibraryReference, saveLibraryReference } from "@/features/asset-library/actions";
import { type LibraryGroup } from "@/features/asset-library/types";
import { referenceVideoUrl } from "@/features/new-video/copy-actions";
import { type BoxReference } from "@/features/new-video/start-video";
import { savedReference, useReference } from "@/features/new-video/use-reference";
import { useLoad } from "@/lib/hooks/use-load";

const NOT_SAVED = "The reference video did not save. Add it again.";

async function personGroup(): Promise<LibraryGroup | null> {
  const { groups } = await readLibrary();
  return groups.find((group) => group.kind === "person") ?? null;
}

/** The reference video added at setup. It goes on the person, so every asset follows it. */
export function useSetupReference() {
  const [removed, setRemoved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const adding = useReference((reference) => void save(reference));
  const person = useLoad(personGroup, "person");
  const saved = person.status === "done" && !removed ? (person.value?.reference ?? null) : null;
  const playable = useLoad(() => referenceVideoUrl(saved?.media_id ?? ""), saved?.media_id ?? null);

  async function save({ key, url, mediaId }: BoxReference): Promise<void> {
    setSaving(true);
    try {
      const group = await personGroup();
      const result = group ? await saveLibraryReference({ id: group.id, url, key, ...(mediaId ? { mediaId } : {}) }) : null;
      if (result?.status === "ok") return;
      adding.clear(NOT_SAVED);
    } catch {
      adding.clear(NOT_SAVED);
    } finally {
      setSaving(false);
    }
  }

  function addLink(url: string): string | null {
    setProblem(null);
    return adding.addLink(url);
  }

  async function remove(): Promise<void> {
    adding.clear();
    setRemoved(true);
    setProblem(null);
    try {
      const group = await personGroup();
      const gone = group?.reference ? await removeLibraryReference(group.id) : null;
      if (gone && gone.status !== "ok") setProblem("The reference video could not be removed. Try again.");
    } catch {
      setProblem("The reference video could not be removed. Try again.");
    }
  }

  return {
    reference: adding.reference ?? (saved ? savedReference(saved, playable.status === "done" ? playable.value : null) : null),
    problem: problem ?? adding.problem,
    busy: saving || (adding.reference?.loading ?? false),
    addLink,
    remove,
  };
}
