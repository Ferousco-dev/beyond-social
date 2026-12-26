"use client";

import { useSyncExternalStore } from "react";

import { readLibrary, type SavedLibrary } from "./actions";
import { withTimeout } from "@/lib/with-timeout";

import { freshness, justSent } from "./freshness";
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
let readAt: number | null = null;

function load(): Promise<LibraryState> {
  pending ??= settled(readLibrary());
  return pending;
}

function settled(reading: Promise<SavedLibrary>): Promise<LibraryState> {
  return withTimeout(reading, LIBRARY_LIMIT_MS)
    .then(({ list: result, groups }): LibraryState => {
      if (result.status === "ok") {
        readAt = Date.now();
        return { status: "ready", assets: result.assets, groups };
      }
      pending = null;
      return { status: "error", message: result.status === "unconfigured" ? "The service is not available right now. Try again in a few minutes." : result.message };
    })
    .catch((): LibraryState => {
      pending = null;
      return { status: "error", message: "Your saved files did not load. Check your connection and try again." };
    });
}

/** Awaited, never `.then`: a promise handed over by the server returns nothing from `then`. */
async function sentOrRead(saved: Promise<SavedLibrary>): Promise<SavedLibrary> {
  const sent = await saved;
  return justSent(sent.readAt, Date.now()) ? sent : readLibrary();
}

/**
 * Uses the files that came with the page as this visit's first read, so nobody
 * waits for a second trip. Never on the server, where this would be shared
 * between people, and never over a read or a change made since.
 */
export function startLibrary(saved: Promise<SavedLibrary>): void {
  if (typeof window === "undefined" || pending !== null || version > 0) return;
  pending = settled(sentOrRead(saved));
}

/** Starts reading the library early, before the step that needs it opens. */
export function preloadLibrary(): void {
  forgetOld();
  void load();
}

/** The library once it has been read, for work that starts before a screen shows it. */
export function readyLibrary(): Promise<LibraryState> {
  forgetOld();
  return load();
}

const LOADING: LibraryState = { status: "loading" };
let snapshot: LibraryState = LOADING;
const watchers = new Set<() => void>();

/** Reads the library (once, shared) and tells every screen showing it, unless a newer read has started. */
function refresh(): void {
  const current = version;
  void load().then((next) => {
    if (current !== version) return;
    if (next.status === "error" && snapshot.status === "ready") return;
    snapshot = next;
    for (const watcher of watchers) watcher();
  });
}

/** Drops a read whose links are about to stop working, or already have. */
function forgetOld(): void {
  const state = readAt === null ? "fresh" : freshness(readAt, Date.now());
  if (state === "fresh") return;
  version += 1;
  pending = null;
  readAt = null;
  if (state === "expired") snapshot = LOADING;
}

function onReturn(): void {
  if (document.visibilityState !== "visible") return;
  forgetOld();
  if (pending !== null) return;
  for (const watcher of watchers) watcher();
  refresh();
}

function watch(onChange: () => void): () => void {
  if (watchers.size === 0) document.addEventListener("visibilitychange", onReturn);
  watchers.add(onChange);
  forgetOld();
  refresh();
  return () => {
    watchers.delete(onChange);
    if (watchers.size === 0) document.removeEventListener("visibilitychange", onReturn);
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
