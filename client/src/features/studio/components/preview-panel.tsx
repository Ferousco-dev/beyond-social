"use client";

import { Maximize, Pause, Play } from "@/components/icons";
import { useRef, useState } from "react";

import { useAttached } from "@/lib/hooks/use-attached";

import { projectDuration } from "../core/find.ts";
import { useCanvasDrag } from "../hooks/use-canvas-drag";
import { usePlayback } from "../hooks/use-playback";
import { formatTimecode } from "../lib/format";
import { selectProject, useStudio } from "../store/editor-store";
import { WordEditor, type VideoBox } from "./word-editor";

/** The canvas is drawn at this short side; CSS scales it to the panel. */
const PREVIEW_SHORT_SIDE = 720;

export function PreviewPanel() {
  const project = useStudio(selectProject);
  const currentTime = useStudio((s) => s.currentTime);
  const playing = useStudio((s) => s.playing);
  const frame = useRef<HTMLDivElement>(null);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  usePlayback(canvas);
  useCanvasDrag(canvas);
  const [video, setVideo] = useState<VideoBox | null>(null);
  useAttached(canvas, (canvas) => {
    const watch = new ResizeObserver(() => setVideo({ left: canvas.offsetLeft, top: canvas.offsetTop, width: canvas.offsetWidth, height: canvas.offsetHeight }));
    watch.observe(canvas);
    if (canvas.parentElement) watch.observe(canvas.parentElement);
    return () => watch.disconnect();
  });

  const duration = projectDuration(project);
  const scale = PREVIEW_SHORT_SIDE / Math.min(project.width, project.height);
  const toggle = (): void => useStudio.getState().togglePlay();

  return (
    <section aria-label="Preview" className="flex h-full min-h-0 flex-col overflow-hidden rounded-md border border-hairline bg-paper">
      <div ref={frame} className="relative flex min-h-0 flex-1 items-center justify-center bg-canvas p-3">
        <canvas
          ref={setCanvas}
          width={Math.round(project.width * scale)}
          height={Math.round(project.height * scale)}
          aria-label="Video preview"
          className="max-h-full max-w-full touch-none rounded-sm bg-black object-contain"
          style={{ aspectRatio: `${project.width} / ${project.height}` }}
        />
        {video ? <WordEditor video={video} /> : null}
      </div>
      <div className="flex h-11 shrink-0 items-center justify-between border-t border-hairline px-3 font-mono text-xs">
        <span>
          <span className="text-primary">{formatTimecode(currentTime)}</span>
          <span className="text-ink-soft"> / {formatTimecode(duration)}</span>
        </span>
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pause" : "Play"}
          title={playing ? "Pause (Space)" : "Play (Space)"}
          className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-cloud focus-visible:bg-cloud focus-visible:text-ink focus-visible:outline-none [&_svg]:size-4"
        >
          {playing ? <Pause /> : <Play />}
        </button>
        <button
          type="button"
          onClick={() => void frame.current?.requestFullscreen()}
          aria-label="Full screen"
          title="Full screen"
          className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-cloud hover:text-ink focus-visible:bg-cloud focus-visible:text-ink focus-visible:outline-none [&_svg]:size-4"
        >
          <Maximize />
        </button>
      </div>
    </section>
  );
}
