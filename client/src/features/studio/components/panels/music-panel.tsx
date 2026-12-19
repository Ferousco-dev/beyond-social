"use client";

import { useRef, useState } from "react";
import { Music2, Trash2, Upload, X } from "@/components/icons";

import { uploadGroupFile } from "@/features/asset-groups/upload";
import { deleteLibraryAsset } from "@/features/asset-library/actions";
import { createLibraryAsset } from "@/lib/parallel-calls/calls";
import { KIND_META } from "@/features/asset-library/types";
import { invalidateLibrary, useLibrary } from "@/features/asset-library/use-library";
import { standardType } from "@/lib/file-type";
import { cn } from "@/lib/utils";

import { contentLength, currentMusic, DEFAULT_MUSIC_VOLUME, setBackgroundMusic } from "../../core/music.ts";
import { pendingId } from "../../core/pending-media.ts";
import { makeId } from "../../lib/format";
import { MakeMusic } from "./make-music";
import { mediaRef } from "../../lib/media-ref";
import { selectProject, useStudio } from "../../store/editor-store";

interface Track {
  /** The library entry, for deleting. Absent while the track is still uploading. */
  readonly assetId?: string;
  readonly uploading?: boolean;
  readonly mediaId: string;
  readonly src: string;
  readonly name: string;
  readonly url?: string;
}

/** Picks a non-colliding label within the server's 60-character limit. */
function uniqueLabel(filename: string, existing: readonly Track[]): string {
  const raw = filename.replace(/\.[^.]+$/, "").replace(/\s+/g, " ").trim().slice(0, 60) || "Music";
  const taken = new Set(existing.map((track) => track.name.toLowerCase()));
  if (!taken.has(raw.toLowerCase())) return raw;
  for (let n = 2; n < 1000; n += 1) {
    const suffix = ` (${n})`;
    const candidate = `${raw.slice(0, 60 - suffix.length).trimEnd()}${suffix}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return raw;
}

/** How long an audio file plays, read from its header without downloading it all. */
function lengthOf(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const audio = new Audio();
    audio.preload = "metadata";
    audio.onloadedmetadata = () => (Number.isFinite(audio.duration) ? resolve(audio.duration) : reject(new Error("unknown length")));
    audio.onerror = () => reject(new Error("unreadable"));
    // A stalled link must not leave the panel waiting for ever.
    window.setTimeout(() => reject(new Error("timed out")), 10_000);
    audio.src = url;
  });
}

/** Background music: pick a track, it fills the whole video under everything else. */
export function MusicPanel() {
  const project = useStudio(selectProject);
  const library = useLibrary();
  const [busy, setBusy] = useState<string | null>(null);
  const [sending, setSending] = useState<readonly Track[]>([]);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const picker = useRef<HTMLInputElement>(null);
  const music = currentMusic(project);
  const length = contentLength(project);
  const own: Track[] =
    library.status === "ready"
      ? library.assets
          .filter((asset) => asset.kind === "music")
          .map((asset) => ({ assetId: asset.id, mediaId: asset.media_id, src: mediaRef(asset.media_id), name: asset.label, url: asset.url }))
      : [];
  const tracks: Track[] = [...sending, ...own.filter((track) => !hidden.has(track.src))];
  const name = music ? (tracks.find((track) => track.src === music.src)?.name ?? "Background music") : null;

  const apply = (next: { src: string; seconds: number; volume: number } | null): void => {
    const failure = useStudio.getState().edit((p) => setBackgroundMusic(p, next, makeId), "music");
    if (failure) useStudio.getState().setNotice(failure);
  };

  async function choose(track: Track): Promise<void> {
    if (length <= 0) return useStudio.getState().setNotice("Add a clip first, so the music has a video to sit under.");
    setBusy(track.src);
    try {
      if (track.url) useStudio.getState().setMediaUrls({ [track.mediaId]: track.url });
      const seconds = track.url ? await lengthOf(track.url) : 0;
      if (seconds <= 0) return useStudio.getState().setNotice("That track could not be read.");
      apply({ src: track.src, seconds, volume: music?.volume ?? DEFAULT_MUSIC_VOLUME });
    } catch {
      useStudio.getState().setNotice("That track could not be read.");
    } finally {
      setBusy(null);
    }
  }

  /**
   * Plays the track under the video at once from this device, and saves it to
   * the library in the background so every project can use it.
   */
  async function upload(file: File | undefined): Promise<void> {
    if (!file) return;
    const type = standardType(file.type, file.name);
    if (!type.startsWith("audio/")) return useStudio.getState().setNotice("Pick an audio file.");
    const local = URL.createObjectURL(file);
    const seconds = await lengthOf(local).catch(() => 0);
    if (seconds <= 0) {
      URL.revokeObjectURL(local);
      return useStudio.getState().setNotice("That file could not be read as audio.");
    }
    const id = pendingId(crypto.randomUUID());
    const stand = mediaRef(id);
    const label = uniqueLabel(file.name, tracks);
    const store = useStudio.getState();
    store.setMediaUrls({ [id]: local });
    setSending((list) => [{ mediaId: id, src: stand, name: label, uploading: true }, ...list]);
    const current = store.history.present;
    if (contentLength(current) > 0) apply({ src: stand, seconds, volume: currentMusic(current)?.volume ?? DEFAULT_MUSIC_VOLUME });
    store.countUpload(1);
    const done = (): void => setSending((list) => list.filter((track) => track.src !== stand));
    try {
      const stored = await uploadGroupFile(file);
      const created = stored.status === "ok" ? await createLibraryAsset({ kind: "music", label, mediaId: stored.mediaId }).catch(() => null) : null;
      if (stored.status !== "ok" || created?.status !== "ok") {
        useStudio.getState().swapMedia(stand, null);
        useStudio.getState().setNotice(`${label} did not upload, so it was taken off. Check your connection and try again.`);
        URL.revokeObjectURL(local);
        return;
      }
      useStudio.getState().setMediaUrls({ [stored.mediaId]: local });
      useStudio.getState().swapMedia(stand, mediaRef(stored.mediaId));
      invalidateLibrary();
    } finally {
      done();
      useStudio.getState().countUpload(-1);
    }
  }

  /** Takes a track out of the person's music for every project. Videos already using it keep it. */
  async function remove(track: Track): Promise<void> {
    if (!track.assetId) return;
    setHidden((set) => new Set(set).add(track.src));
    const result = await deleteLibraryAsset(track.assetId).catch(() => null);
    if (result?.status === "ok") return invalidateLibrary();
    setHidden((set) => {
      const next = new Set(set);
      next.delete(track.src);
      return next;
    });
    useStudio.getState().setNotice(`${track.name} could not be deleted. Try again.`);
  }

  return (
    <div className="space-y-5 p-3">
      <input
        ref={picker}
        type="file"
        accept={KIND_META.music.accept}
        hidden
        onChange={(event) => {
          void upload(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <button type="button" onClick={() => picker.current?.click()} className="btn btn-secondary btn-md w-full">
        <Upload className="size-4" aria-hidden />
        Upload music
      </button>
      <p className="-mt-3 text-xs text-ink-soft">MP3, M4A, WAV, or OGG (up to 25 MB).</p>

      {music ? (
        <section aria-label="Background music" className="space-y-3 rounded-lg border border-hairline p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="flex min-w-0 items-center gap-2 text-sm font-medium text-ink">
              <Music2 className="size-4 shrink-0 text-primary" aria-hidden />
              <span className="truncate">{name}</span>
            </p>
            <button type="button" aria-label="Remove the music" onClick={() => apply(null)} className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-cloud hover:text-ink">
              <X className="size-4" aria-hidden />
            </button>
          </div>
          <label className="flex items-center gap-3 text-xs text-ink-soft">
            Volume
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={music.volume}
              onChange={(event) => apply({ ...music, volume: Number(event.target.value) })}
              className="flex-1 accent-primary"
            />
            <span className="w-9 text-right tabular-nums">{Math.round(music.volume * 100)}%</span>
          </label>
          <button type="button" onClick={() => apply(music)} className="text-xs font-medium text-primary hover:underline">
            Fit to the video again
          </button>
        </section>
      ) : null}

      <MakeMusic
        videoSeconds={length}
        onMade={(track) => {
          if (contentLength(useStudio.getState().history.present) > 0) void choose(track);
        }}
      />

      <TrackList title="Your music" tracks={tracks} current={music?.src} busy={busy} onChoose={(track) => void choose(track)} onRemove={(track) => void remove(track)}>
        {library.status === "loading" ? <p className="text-xs text-ink-soft">Loading your music…</p> : null}
        {library.status === "error" ? (
          <p role="alert" className="text-xs text-destructive">
            {library.message}
          </p>
        ) : null}
        {library.status === "ready" && tracks.length === 0 ? (
          <p className="text-xs text-ink-soft">No saved tracks yet.</p>
        ) : null}
      </TrackList>
    </div>
  );
}

function TrackList({
  title,
  tracks,
  current,
  busy,
  onChoose,
  onRemove,
  children,
}: {
  title: string;
  tracks: readonly Track[];
  current: string | undefined;
  busy: string | null;
  onChoose: (track: Track) => void;
  onRemove: (track: Track) => void;
  children?: React.ReactNode;
}) {
  return (
    <section aria-label={title} className="space-y-1.5">
      <h3 className="text-xs text-ink-soft">{title}</h3>
      {children}
      <ul className="space-y-1">
        {tracks.map((track) => (
          <TrackRow key={track.src} track={track} current={current === track.src} busy={busy} onChoose={onChoose} onRemove={onRemove} />
        ))}
      </ul>
    </section>
  );
}

function TrackRow({
  track,
  current,
  busy,
  onChoose,
  onRemove,
}: {
  track: Track;
  current: boolean;
  busy: string | null;
  onChoose: (track: Track) => void;
  onRemove: (track: Track) => void;
}) {
  const [asking, setAsking] = useState(false);
  const status = track.uploading ? "Uploading…" : busy === track.src ? "Adding…" : current ? "Playing under video" : "Use";
  return (
    <li className={cn("flex items-center gap-1 rounded-md border pr-1 transition-colors", current ? "border-primary" : "border-hairline hover:bg-cloud")}>
      <button
        type="button"
        onClick={() => onChoose(track)}
        disabled={busy !== null || track.uploading === true}
        aria-pressed={current}
        className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-sm text-ink focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-default"
      >
        <span className="truncate">{track.name}</span>
        <span className="shrink-0 text-xs text-ink-soft">{status}</span>
      </button>
      {track.assetId ? (
        asking ? (
          <span className="flex shrink-0 items-center gap-1">
            <button type="button" onClick={() => onRemove(track)} className="rounded-full px-2 py-1 text-xs font-medium text-destructive hover:bg-destructive/10">
              Delete
            </button>
            <button type="button" aria-label="Keep it" onClick={() => setAsking(false)} className="inline-flex size-7 items-center justify-center rounded-full text-ink-soft hover:bg-cloud hover:text-ink">
              <X className="size-4" aria-hidden />
            </button>
          </span>
        ) : (
          <button type="button" aria-label={`Delete ${track.name}`} onClick={() => setAsking(true)} className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-cloud hover:text-destructive">
            <Trash2 className="size-4" aria-hidden />
          </button>
        )
      ) : null}
    </li>
  );
}
