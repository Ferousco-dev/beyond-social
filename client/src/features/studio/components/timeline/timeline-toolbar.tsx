"use client";

import { Columns3, Copy, Loader2, Magnet, Redo2, Scissors, Trash2, Undo2, ZoomIn, ZoomOut } from "@/components/icons";
import { type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { gapsIn } from "../../core/scenes.ts";
import { STUDIO_ZOOM } from "../../config";
import { selectProject, useStudio } from "../../store/editor-store";
import { useTimelineActions } from "../../hooks/use-timeline-actions";

function ToolButton({ label, onClick, disabled, active, children }: { label: string; onClick: () => void; disabled?: boolean; active?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-cloud hover:text-ink focus-visible:bg-cloud focus-visible:text-ink focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:size-4",
        active && "bg-cloud text-ink",
      )}
    >
      {children}
    </button>
  );
}

export function TimelineToolbar() {
  const project = useStudio(selectProject);
  const zoom = useStudio((s) => s.zoom);
  const snapping = useStudio((s) => s.snapping);
  const selection = useStudio((s) => s.selection);
  const canUndo = useStudio((s) => s.history.past.length > 0);
  const canRedo = useStudio((s) => s.history.future.length > 0);
  const hasVideo = project.tracks.some((t) => t.kind === "video" && t.items.length > 0);
  const { undo, redo, zoomBy, setZoom, toggleSnapping } = useStudio.getState();
  const { split, remove, duplicate, joinScenes, splitScenes, detectingScenes } = useTimelineActions();

  return (
    <div className="flex h-10 shrink-0 items-center justify-between gap-2 overflow-x-auto border-b border-hairline px-2">
      <div className="flex items-center gap-0.5">
        <ToolButton label="Undo" disabled={!canUndo} onClick={undo}><Undo2 /></ToolButton>
        <ToolButton label="Redo" disabled={!canRedo} onClick={redo}><Redo2 /></ToolButton>
        <span className="mx-1 h-4 w-px bg-hairline" />
        <ToolButton label="Split at playhead (B)" onClick={split}><Scissors /></ToolButton>
        <button
          type="button"
          title="Detect and split individual scenes"
          aria-label="Split into scenes"
          disabled={!hasVideo || detectingScenes}
          onClick={() => void splitScenes()}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-2 text-xs font-medium text-ink-soft transition-colors hover:bg-cloud hover:text-ink focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40"
        >
          {detectingScenes ? <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden /> : <Columns3 className="size-3.5" aria-hidden />}
          <span className="hidden sm:inline">{detectingScenes ? "Detecting…" : "Split scenes"}</span>
        </button>
        <ToolButton label="Duplicate" disabled={!selection} onClick={duplicate}><Copy /></ToolButton>
        <ToolButton label="Delete (Backspace)" disabled={!selection} onClick={() => remove()}><Trash2 /></ToolButton>
        <span className="mx-1 h-4 w-px bg-hairline" />
        <ToolButton label="Snap to edges" active={snapping} onClick={toggleSnapping}><Magnet /></ToolButton>
        {gapsIn(project).length > 0 ? (
          <button type="button" onClick={joinScenes} className="inline-flex h-8 shrink-0 cursor-pointer items-center rounded-full bg-primary/10 px-3 text-xs font-medium text-primary focus-visible:outline-2 focus-visible:outline-primary">
            Close gaps
          </button>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <ToolButton label="Zoom out" onClick={() => zoomBy(1 / STUDIO_ZOOM.STEP)}><ZoomOut /></ToolButton>
        <input
          type="range"
          aria-label="Zoom"
          min={STUDIO_ZOOM.MIN}
          max={STUDIO_ZOOM.MAX}
          value={zoom}
          onChange={(event) => setZoom(Number(event.target.value))}
          className="hidden h-1 w-24 cursor-pointer accent-primary sm:block"
        />
        <ToolButton label="Zoom in" onClick={() => zoomBy(STUDIO_ZOOM.STEP)}><ZoomIn /></ToolButton>
      </div>
    </div>
  );
}
