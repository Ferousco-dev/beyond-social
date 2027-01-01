"use client";

import { AudioLines, Captions, Film, Image as ImageIcon, Mic, Music, Type, type IconComponent } from "@/components/icons";
import { useCallback, useRef, useState, type DragEvent } from "react";

import { endOf, locate, projectDuration, speedOf, timelineEnd } from "../../core/find.ts";
import { moveClip, scenesOf, trimClip } from "../../core/scenes.ts";
import { type Item, type Project, type Track, type TrackKind } from "../../core/types.ts";
import { READY_MUSIC, songSrc } from "../../core/ready-music.ts";
import { MUSIC_TRACK_ID } from "../../core/music.ts";
import { audioRole, speaks, type AudioRole } from "../../core/voices.ts";
import { STUDIO_TIMELINE } from "../../config";
import { snapTo } from "../../lib/format";
import { soundFor, soundId } from "../../lib/sounds";
import { useUpload } from "../../hooks/use-upload";
import { ASSET_DRAG_TYPE, placeAsset, readDraggedAsset } from "../../lib/place-asset";
import { selectProject, useStudio } from "../../store/editor-store";
import { TimelineItem, type DragMode } from "./timeline-item";
import { TimelineRuler } from "./timeline-ruler";
import { TimelineToolbar } from "./timeline-toolbar";
import { TransitionJoints } from "./transition-joints";
import { VideoFilmstrip } from "./video-filmstrip";
import { cn } from "@/lib/utils";

const TRACK_LOOK: Record<TrackKind, { label: string; Icon: IconComponent; colour: string }> = {
  text: { label: "Text", Icon: Type, colour: "bg-(--color-clip-text)" },
  caption: { label: "Captions", Icon: Captions, colour: "bg-clip-caption" },
  overlay: { label: "On top", Icon: ImageIcon, colour: "bg-clip-image" },
  video: { label: "Video", Icon: Film, colour: "bg-clip-video" },
  audio: { label: "Audio", Icon: AudioLines, colour: "bg-clip-audio" },
};

function itemLabel(item: Item, project: Project): string {
  switch (item.kind) {
    case "caption":
    case "text":
      return item.text || "Text";
    default:
      return project.assets?.find((a) => a.src === item.src)?.name ?? soundFor(soundId(item.src) ?? "")?.name ?? READY_MUSIC.find((song) => songSrc(song) === item.src)?.name ?? (item.kind === "image" ? "Image" : item.kind === "audio" ? "Audio" : "Video");
  }
}

function snapPoints(project: Project, ignoreId: string, time: number): number[] {
  const points = [0, time];
  for (const track of project.tracks) for (const item of track.items) if (item.id !== ignoreId) points.push(item.start, endOf(item));
  return points;
}

export function Timeline() {
  const project = useStudio(selectProject);
  const zoom = useStudio((s) => s.zoom);
  const selection = useStudio((s) => s.selection);
  const currentTime = useStudio((s) => s.currentTime);
  const content = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  /** A scene being dragged follows the pointer while the others make room for it. */
  const [lifted, setLifted] = useState<{ readonly id: string; readonly start: number } | null>(null);
  const { upload } = useUpload();
  const videoEnd = projectDuration(project);
  const songRunsOver = videoEnd > 0 && timelineEnd(project) > videoEnd + 1e-3;
  const span = timelineEnd(project) + STUDIO_TIMELINE.TAIL_SECONDS;

  const scrub = useCallback((clientX: number): void => {
    const box = content.current?.getBoundingClientRect();
    if (!box) return;
    useStudio.getState().seek((clientX - box.left) / useStudio.getState().zoom);
    const move = (e: PointerEvent): void => useStudio.getState().seek((e.clientX - box.left) / useStudio.getState().zoom);
    const stop = (): void => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
  }, []);

  const drag = (live: Item, mode: DragMode, seconds: number): void => {
    const state = useStudio.getState();
    const base = state.gestureBase ?? state.history.present;
    // Offsets are measured from where the drag began, not from the live preview.
    const item = locate(base, live.id)?.item ?? live;
    const threshold = STUDIO_TIMELINE.SNAP_THRESHOLD_PX / state.zoom;
    const points = state.snapping ? snapPoints(base, item.id, state.currentTime) : [];
    const snap = (t: number): number => snapTo(t, points, threshold);
    if (mode === "move") {
      const start = Math.max(0, snap(item.start + seconds));
      // Snap the leading edge, or the trailing one if that is closer.
      const trailing = snap(item.start + seconds + item.duration) - item.duration;
      const chosen = Math.abs(start - (item.start + seconds)) <= Math.abs(trailing - (item.start + seconds)) ? start : Math.max(0, trailing);
      if (scenesOf(base).some((scene) => scene.id === item.id)) setLifted({ id: item.id, start: Math.max(0, item.start + seconds) });
      state.drag((p) => moveClip(p, item.id, chosen));
    } else if (mode === "start") state.drag((p) => trimClip(p, item.id, "start", Math.min(snap(item.start + seconds), endOf(item))));
    else state.drag((p) => trimClip(p, item.id, "end", snap(endOf(item) + seconds)));
  };

  const accepts = (event: DragEvent): boolean => event.dataTransfer.types.includes(ASSET_DRAG_TYPE) || event.dataTransfer.types.includes("Files");

  /** A file from the library lands where it is dropped; a file from the desktop is uploaded first. */
  const drop = async (event: DragEvent): Promise<void> => {
    event.preventDefault();
    setOver(false);
    const box = content.current?.getBoundingClientRect();
    if (!box) return;
    const at = Math.max(0, (event.clientX - box.left) / useStudio.getState().zoom);
    const dragged = readDraggedAsset(event.dataTransfer);
    if (dragged) return placeAsset(dragged, at);
    let cursor = at;
    for (const file of Array.from(event.dataTransfer.files)) {
      const kind = file.type.startsWith("video/") ? "video" : file.type.startsWith("audio/") ? "audio" : file.type.startsWith("image/") ? "image" : null;
      if (!kind) {
        useStudio.getState().setNotice(`${file.name} is not a video, sound or picture.`);
        continue;
      }
      const uploaded = await upload(file, kind);
      if (!uploaded) continue;
      placeAsset(uploaded, cursor);
      cursor += uploaded.duration ?? 3;
    }
  };

  const rows = project.tracks.filter((track) => track.items.length > 0 || track.kind === "video");
  const order: TrackKind[] = ["text", "overlay", "caption", "video", "audio"];
  rows.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));

  return (
    <section aria-label="Timeline" data-tour="studio-timeline" className="flex h-full min-h-0 flex-col overflow-hidden rounded-md border border-hairline bg-paper">
      <TimelineToolbar />
      <div className="relative min-h-0 flex-1 overflow-auto">
        <div className="flex min-h-full min-w-max">
          <div className="sticky left-0 z-30 flex w-[84px] shrink-0 flex-col border-r border-hairline bg-paper sm:w-[104px]">
            <div className="sticky top-0 z-10 shrink-0 border-b border-hairline bg-paper" style={{ height: STUDIO_TIMELINE.RULER_HEIGHT }} />
            <div className="flex flex-col py-1.5" style={{ gap: STUDIO_TIMELINE.TRACK_GAP }}>
              {rows.map((track) => {
                const { label, Icon } = track.id === MUSIC_TRACK_ID ? { label: "Music", Icon: Music } : TRACK_LOOK[track.kind];
                return (
                  <div key={track.id} className="flex items-center gap-2 px-2 text-xs text-ink-soft sm:px-3" style={{ height: STUDIO_TIMELINE.TRACK_HEIGHTS[track.kind] }}>
                    <Icon className="size-4 shrink-0" aria-hidden />
                    <span className="truncate">{label}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <div ref={content} className="relative flex flex-col" style={{ width: Math.max(span * zoom, 1) }}>
            <TimelineRuler zoom={zoom} span={span} onScrub={scrub} />
            <div
              className={cn("relative flex flex-1 flex-col py-1.5 transition-colors", over && "bg-primary/10")}
              style={{ gap: STUDIO_TIMELINE.TRACK_GAP }}
              onDragOver={(event) => {
                if (!accepts(event)) return;
                event.preventDefault();
                setOver(true);
              }}
              onDragLeave={() => setOver(false)}
              onDrop={(event) => void drop(event)}
              onPointerDown={(event) => {
                useStudio.getState().select(null);
                scrub(event.clientX);
              }}
            >
              {rows.map((track) => (
                <TrackRow key={track.id} track={track} project={project} zoom={zoom} selection={selection} lifted={lifted} onDrag={drag} onDrop={() => setLifted(null)} />
              ))}
            </div>
            {songRunsOver ? (
              <div
                title="Not heard: the video ends here"
                className="pointer-events-none absolute bottom-0 right-0 z-10 border-l border-dashed border-ink-soft/50 bg-canvas/55"
                style={{ left: videoEnd * zoom, top: STUDIO_TIMELINE.RULER_HEIGHT }}
              />
            ) : null}
            <div className="pointer-events-none absolute inset-y-0 z-20 w-px bg-primary" style={{ left: currentTime * zoom }}>
              <span className="absolute -left-[5px] top-0 size-[11px] rounded-b-sm bg-primary" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Each kind of sound looks different on the Audio row, so a voice is never mistaken for music. */
const AUDIO_LOOK: Record<AudioRole, { word: string; Icon: IconComponent; colour: string }> = {
  voice: { word: "Voice", Icon: Mic, colour: "bg-clip-voice" },
  music: { word: "Music", Icon: Music, colour: "bg-clip-music" },
  sound: { word: "Sound", Icon: AudioLines, colour: "bg-clip-audio" },
};

function TrackRow({ track, project, zoom, selection, lifted, onDrag, onDrop }: { track: Track; project: Project; zoom: number; selection: string | null; lifted: { readonly id: string; readonly start: number } | null; onDrop: () => void; onDrag: (item: Item, mode: DragMode, seconds: number) => void }) {
  const { colour } = TRACK_LOOK[track.kind];
  const sorted = [...track.items].sort((a, b) => a.start - b.start);
  const aspectRatio = project.height > 0 ? project.width / project.height : 9 / 16;

  return (
    <div className="relative" style={{ height: STUDIO_TIMELINE.TRACK_HEIGHTS[track.kind] }}>
      {sorted.map((item, index) => {
        const widthPx = Math.max(2, item.duration * zoom);
        const rawLabel = itemLabel(item, project);
        const audio = item.kind === "audio" ? AUDIO_LOOK[audioRole(project, track.id, item)] : null;
        const talks = item.kind === "video" && item.volume > 0 && speaks(project, item);
        const sceneTitle =
          item.kind === "video"
            ? rawLabel === "AI scene" || rawLabel === "Video" || /^Part \d+$/.test(rawLabel)
              ? `Scene ${index + 1}`
              : `Scene ${index + 1} · ${rawLabel}`
            : rawLabel;

        return (
          <TimelineItem
            key={item.id}
            start={lifted?.id === item.id ? lifted.start : item.start}
            end={(lifted?.id === item.id ? lifted.start : item.start) + item.duration}
            lifted={lifted?.id === item.id}
            zoom={zoom}
            label={audio ? `${audio.word}: ${rawLabel}` : talks ? `${sceneTitle}, someone talks` : sceneTitle}
            selected={item.id === selection}
            className={audio?.colour ?? colour}
            onSelect={() => useStudio.getState().select(item.id)}
            onDrag={(mode, seconds) => onDrag(item, mode, seconds)}
            onDragEnd={() => {
              onDrop();
              useStudio.getState().endDrag();
            }}
          >
            {item.kind === "video" ? (
              <>
                <VideoFilmstrip
                  src={item.src}
                  trimIn={item.trimIn}
                  duration={item.duration}
                  speed={speedOf(item)}
                  widthPx={widthPx}
                  aspectRatio={aspectRatio}
                />
                <div className="pointer-events-none relative z-[1] flex h-full items-start justify-between gap-1.5 bg-gradient-to-b from-black/75 via-black/25 to-transparent px-2 pt-1 text-[11px] font-medium text-white">
                  <span className="flex min-w-0 items-center gap-1">
                    {talks ? <Mic className="size-3 shrink-0 drop-shadow-xs" aria-hidden /> : null}
                    <span className="truncate drop-shadow-xs">{sceneTitle}</span>
                  </span>
                  {widthPx >= 96 ? (
                    <span className="shrink-0 rounded bg-black/55 px-1 py-0.2 font-mono text-[10px] text-white/90">
                      {item.duration.toFixed(1)}s
                    </span>
                  ) : null}
                </div>
              </>
            ) : (
              <span className="pointer-events-none flex items-center gap-1 truncate px-2 text-white" style={{ height: `${STUDIO_TIMELINE.TRACK_HEIGHTS[track.kind]}px` }}>
                {audio ? <audio.Icon className="size-3 shrink-0" aria-hidden /> : null}
                <span className="truncate">{rawLabel}</span>
              </span>
            )}
          </TimelineItem>
        );
      })}
      {track.kind === "video" && lifted === null ? <TransitionJoints items={sorted} zoom={zoom} /> : null}
    </div>
  );
}
