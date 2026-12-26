"use client";

import { useRef, useState, type ReactNode } from "react";

import { Pause, Play } from "@/components/icons";
import { type LibraryAsset } from "@/features/asset-library/types";

const WAVE = [5, 11, 18, 9, 22, 14, 7, 16, 20, 10, 15, 6] as const;

/** The picked voice as a sound wave, played and paused in place. */
export function PlayVoice({ asset }: { asset: LibraryAsset }): ReactNode {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const Icon = playing ? Pause : Play;

  function toggle(): void {
    const player = audio.current;
    if (!player) return;
    if (playing) player.pause();
    else void player.play().catch(() => setPlaying(false));
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={!asset.url}
      aria-label={playing ? "Pause the voice" : "Play the voice"}
      title="Voice"
      data-playing={playing}
      className="group/play flex h-[52px] cursor-pointer items-center gap-3 rounded-full pl-3 pr-4 text-ink transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-default disabled:text-ink-soft"
    >
      <Icon className="size-4" aria-hidden />
      <span aria-hidden className="flex h-6 items-center gap-[3px]">
        {WAVE.map((height, index) => (
          <span key={index} className="bs-voice-bar w-[3px] rounded-full bg-current" style={{ height, animationDelay: `${(index % 5) * -0.17}s` }} />
        ))}
      </span>
      <audio ref={audio} src={asset.url ?? undefined} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
    </button>
  );
}
