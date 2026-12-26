"use client";

import { useRef, useState, type ReactNode } from "react";

import { Pause, Play } from "@/components/icons";
import { cn } from "@/lib/utils";

import { startWithin } from "../copy-reference";

/** The piece of the reference video a line copies. Press it to watch only that piece, without sound. */
export function ReferencePiece({ src, from, seconds, number, className }: { src: string; from: number; seconds: number; number: number; className: string }): ReactNode {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const Icon = playing ? Pause : Play;

  function toggle(): void {
    const player = video.current;
    if (!player) return;
    if (playing) player.pause();
    else void player.play().catch(() => setPlaying(false));
  }

  function openOnPiece(): void {
    const player = video.current;
    if (player) player.currentTime = startWithin(from, seconds, player.duration);
  }

  function stayInPiece(): void {
    const player = video.current;
    if (!player) return;
    const start = startWithin(from, seconds, player.duration);
    if (player.currentTime >= start + seconds || player.currentTime < start - 0.5) player.currentTime = start;
  }

  return (
    <button type="button" onClick={toggle} aria-label={`${playing ? "Pause" : "Watch"} what line ${number} copies`} title="Copied from your reference" className={cn("group/piece relative block shrink-0 cursor-pointer overflow-hidden rounded-xl bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary", className)}>
      <video ref={video} src={src} muted loop playsInline preload="metadata" onLoadedMetadata={openOnPiece} onTimeUpdate={stayInPiece} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} className="size-full object-cover" />
      <span className={cn("absolute bottom-1 left-1 grid size-5 place-items-center rounded-full bg-black/70 text-white transition-opacity", playing && "opacity-0 group-hover/piece:opacity-100")}>
        <Icon className="size-2.5" aria-hidden />
      </span>
    </button>
  );
}
