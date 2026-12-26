"use client";

import { useRef, useState, type ReactNode, type Ref } from "react";

import { Pause, Play } from "@/components/icons";

import { clock } from "../media/voice-audio";
import { WAVE_BARS, barHeight, waveOf } from "../media/voice-wave";

const FRAME = "flex h-14 min-w-0 flex-1 items-center gap-[2px]";
const BAR = "h-full flex-1 rounded-full";

/** Draws the last few seconds of the voice, newest on the right. Written straight to the bars so it keeps up with speech. */
export function drawLiveWave(wave: HTMLElement | null, levels: readonly number[]): void {
  if (!wave) return;
  const missing = WAVE_BARS - levels.length;
  for (let index = 0; index < wave.children.length; index += 1) {
    const bar = wave.children[index];
    if (bar instanceof HTMLElement) bar.style.transform = `scaleY(${barHeight(levels[index - missing] ?? 0)})`;
  }
}

export function LiveWave({ ref }: { readonly ref: Ref<HTMLDivElement> }): ReactNode {
  return (
    <div ref={ref} className={FRAME} aria-hidden>
      {Array.from({ length: WAVE_BARS }, (_, index) => (
        <span key={index} className={`${BAR} bg-primary transition-transform duration-75`} style={{ transform: `scaleY(${barHeight(0)})` }} />
      ))}
    </div>
  );
}

/** Plays a recording back over its own wave. Drag or use the arrow keys to move through it. */
export function VoicePlayer({ url, seconds, levels }: { readonly url: string; readonly seconds: number; readonly levels: readonly number[] }): ReactNode {
  const audio = useRef<HTMLAudioElement>(null);
  const frame = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [bars] = useState(() => waveOf(levels));

  function follow(): void {
    const player = audio.current;
    if (!player) return;
    setAt(player.currentTime);
    if (!player.paused) frame.current = requestAnimationFrame(follow);
  }

  function toggle(): void {
    const player = audio.current;
    if (!player) return;
    if (player.paused) void player.play().catch(() => setPlaying(false));
    else player.pause();
  }

  return (
    <div className="flex w-full items-center gap-3">
      <audio
        ref={audio}
        src={url}
        onPlay={() => {
          setPlaying(true);
          cancelAnimationFrame(frame.current);
          follow();
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setAt(0);
        }}
      />
      <button type="button" onClick={toggle} aria-label={playing ? "Pause" : "Play your recording"} className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-full bg-primary text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
        {playing ? <Pause className="size-5" aria-hidden /> : <Play className="size-5" aria-hidden />}
      </button>
      <div className="relative flex min-w-0 flex-1 rounded-lg focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary">
        <div className={FRAME} aria-hidden>
          {bars.map((height, index) => (
            <span key={index} className={`${BAR} ${at > 0 && index / WAVE_BARS <= at / seconds ? "bg-primary" : "bg-primary/25"}`} style={{ transform: `scaleY(${height})` }} />
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={seconds}
          step={0.05}
          value={Math.min(at, seconds)}
          aria-label="Move through your recording"
          aria-valuetext={clock(at)}
          className="absolute inset-0 !h-full w-full cursor-pointer opacity-0"
          onChange={(event) => {
            const next = Number(event.target.value);
            if (audio.current) audio.current.currentTime = next;
            setAt(next);
          }}
        />
      </div>
      <span className="w-10 shrink-0 text-right font-mono text-sm tabular-nums text-ink">{clock(at > 0 ? at : seconds)}</span>
    </div>
  );
}
