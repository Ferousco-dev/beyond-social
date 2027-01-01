"use client";

import { useRef, useState } from "react";
import { Check, Music2, Pause, Play, Trash2, Upload, X } from "@/components/icons";

import { uploadGroupFile } from "@/features/asset-groups/upload";
import { deleteLibraryAsset } from "@/features/asset-library/actions";
import { createLibraryAsset } from "@/lib/parallel-calls/calls";
import { KIND_META } from "@/features/asset-library/types";
import { invalidateLibrary, useLibrary } from "@/features/asset-library/use-library";
import { standardType } from "@/lib/file-type";

import { contentLength, currentMusic, DEFAULT_MUSIC_VOLUME, setBackgroundMusic } from "../../core/music.ts";
import { READY_MUSIC, songSrc } from "../../core/ready-music.ts";
import { pendingId } from "../../core/pending-media.ts";
import { makeId } from "../../lib/format";
import { MakeMusic } from "./make-music";
import { mediaRef } from "../../lib/media-ref";
import { selectProject, useStudio } from "../../store/editor-store";
import { cn } from "@/lib/utils";

interface Track {
  /** The library entry, for deleting. Absent while the track is still uploading. */
  readonly assetId?: string;
  readonly uploading?: boolean;
  readonly mediaId: string;
  readonly src: string;
  readonly name: string;
  readonly url?: string;
  readonly mood?: string;
}

const READY: readonly Track[] = READY_MUSIC.map((song) => ({ mediaId: song.file, src: songSrc(song), name: song.name, url: songSrc(song), mood: song.mood }));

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
      {READY.length > 0 ? <TrackList title="Ready to use" tracks={READY} current={music?.src} busy={busy} onChoose={(track) => void choose(track)} /> : null}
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

      <MakeMusic
        videoSeconds={length}
        onMade={(track) => {
          if (contentLength(useStudio.getState().history.present) > 0) void choose(track);
        }}
      />

      <TrackList title="Your music" tracks={tracks} current={music?.src} busy={busy} onChoose={(track) => void choose(track)} onRemove={(track) => void remove(track)}>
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

/** Stops the song being tried, in whichever list it is. */
let quiet: (() => void) | null = null;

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
  onRemove?: (track: Track) => void;
  children?: React.ReactNode;
}) {
  const player = useRef<HTMLAudioElement | null>(null);
  const [hearing, setHearing] = useState<string | null>(null);

  const stop = (): void => {
    quiet = null;
    player.current?.pause();
    setHearing(null);
  };

  const listen = (track: Track): void => {
    if (hearing === track.src) return quiet?.();
    const url = track.url ?? useStudio.getState().mediaUrls[track.mediaId];
    if (!url) return;
    quiet?.();
    useStudio.getState().setPlaying(false);
    const unwatch = useStudio.subscribe((state) => {
      if (state.playing) quiet?.();
    });
    quiet = () => {
      unwatch();
      stop();
    };
    const audio = player.current ?? new Audio();
    player.current = audio;
    audio.onended = () => setHearing(null);
    audio.src = url;
    void audio.play().then(
      () => setHearing(track.src),
      () => setHearing(null),
    );
  };

  return (
    <section aria-label={title} className="space-y-2">
      <h3 className="text-xs text-ink-soft">{title}</h3>
      {children}
      <ul ref={() => () => player.current?.pause()} className="-mx-1.5 space-y-0.5">
        {tracks.map((track) => (
          <TrackRow
            key={track.src}
            track={track}
            current={current === track.src}
            hearing={hearing === track.src}
            busy={busy}
            onListen={listen}
            onChoose={(chosen) => {
              stop();
              onChoose(chosen);
            }}
            onRemove={onRemove}
          />
        ))}
      </ul>
    </section>
  );
}

function TrackRow({
  track,
  current,
  hearing,
  busy,
  onListen,
  onChoose,
  onRemove,
}: {
  track: Track;
  current: boolean;
  hearing: boolean;
  busy: string | null;
  onListen: (track: Track) => void;
  onChoose: (track: Track) => void;
  onRemove: ((track: Track) => void) | undefined;
}) {
  const [asking, setAsking] = useState(false);
  const adding = busy === track.src;
  const status = track.uploading ? "Uploading" : adding ? "Adding" : null;
  return (
    <li className="group flex items-center gap-3 rounded-xl px-1.5 py-1.5 transition-colors hover:bg-ink/[0.05]">
      <button
        type="button"
        onClick={() => onListen(track)}
        aria-label={hearing ? `Stop ${track.name}` : `Listen to ${track.name}`}
        className={cn("group/disc relative inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ink/[0.07] text-ink-soft transition-colors hover:bg-ink/15 hover:text-ink", hearing && "bg-ink/15 text-ink")}
      >
        {hearing ? (
          <Pause className="size-4" aria-hidden />
        ) : (
          <>
            <Music2 className="size-4 group-hover/disc:hidden" aria-hidden />
            <Play className="hidden size-4 translate-x-px group-hover/disc:block" aria-hidden />
          </>
        )}
      </button>
      <button
        type="button"
        onClick={() => onChoose(track)}
        disabled={busy !== null || track.uploading === true}
        aria-pressed={current}
        title={current ? "In your video" : "Add to your video"}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1 text-left disabled:cursor-default"
      >
        <span className="truncate text-sm text-ink">{track.name}</span>
        {track.mood && !status ? <span className="shrink-0 text-xs text-ink-soft">{track.mood}</span> : null}
        {status ? <span className="shrink-0 text-xs text-ink-soft">{status}</span> : null}
        {current && !status ? <Check className="size-4 shrink-0 text-ink" aria-label="In your video" /> : null}
      </button>
      {track.assetId && onRemove ? (
        asking ? (
          <span className="flex shrink-0 items-center gap-1">
            <button type="button" onClick={() => onRemove(track)} className="rounded-full px-2.5 py-1 text-xs font-medium text-destructive hover:bg-destructive/10">
              Delete
            </button>
            <button type="button" aria-label="Keep it" onClick={() => setAsking(false)} className="inline-flex size-7 items-center justify-center rounded-full text-ink-soft hover:bg-ink/[0.07] hover:text-ink">
              <X className="size-4" aria-hidden />
            </button>
          </span>
        ) : (
          <button
            type="button"
            aria-label={`Delete ${track.name}`}
            onClick={() => setAsking(true)}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-ink-soft opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:bg-ink/[0.07] hover:text-ink"
          >
            <Trash2 className="size-4" aria-hidden />
          </button>
        )
      ) : null}
    </li>
  );
}
