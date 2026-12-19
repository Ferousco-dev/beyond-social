"use client";

import { useSyncExternalStore } from "react";

import { listLibraryAssets, listLibraryGroups } from "./actions";
import { withTimeout } from "@/lib/with-timeout";

import type { LibraryAsset, LibraryGroup } from "./types";

const LIBRARY_LIMIT_MS = 20_000;

type LibraryState =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly assets: readonly LibraryAsset[]; readonly groups: readonly LibraryGroup[] }
  | { readonly status: "error"; readonly message: string };

// One read per visit: every step that offers saved assets shares it, so moving
// between steps never waits on the library again.
let pending: Promise<LibraryState> | null = null;
let version = 0;

function load(): Promise<LibraryState> {
  pending ??= withTimeout(Promise.all([listLibraryAssets(), listLibraryGroups()]), LIBRARY_LIMIT_MS)
    .then(([result, groups]): LibraryState => {
      if (result.status === "ok") return { status: "ready", assets: result.assets, groups };
      pending = null;
      return { status: "error", message: result.status === "unconfigured" ? "The service is not available right now. Try again in a few minutes." : result.message };
    })
    .catch((): LibraryState => {
      pending = null;
      return { status: "error", message: "Your saved files did not load. Check your connection and try again." };
    });
  return pending;
}

/** Starts reading the library early, before the step that needs it opens. */
export function preloadLibrary(): void {
  void load();
}

const LOADING: LibraryState = { status: "loading" };
let snapshot: LibraryState = LOADING;
const watchers = new Set<() => void>();

/** Reads the library (once, shared) and tells every screen showing it, unless a newer read has started. */
function refresh(): void {
  const current = version;
  void load().then((next) => {
    if (current !== version) return;
    snapshot = next;
    for (const watcher of watchers) watcher();
  });
}

function watch(onChange: () => void): () => void {
  watchers.add(onChange);
  refresh();
  return () => {
    watchers.delete(onChange);
  };
}

/** The person's saved assets, read once and shared by every step that needs them. */
export function useLibrary(): LibraryState {
  return useSyncExternalStore(watch, () => snapshot, () => LOADING);
}

/** Forgets the shared read after the library changes, so the next step sees it. */
export function invalidateLibrary(): void {
  version += 1;
  pending = null;
  if (watchers.size > 0) refresh();
}
