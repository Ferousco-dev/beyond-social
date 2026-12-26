"use client";

import { useState, type ReactNode } from "react";

import { useAttached } from "@/lib/hooks/use-attached";

import { calmLight } from "../calm-light";
import { warpLight } from "../warp-light";

/** Fills the length slider with moving light: a sprint at three minutes, a slow drift on Auto. With reduced motion on, one still picture of it. */
export function WarpBar({ calm = false }: { calm?: boolean }): ReactNode {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);

  useAttached(canvas, (element) => {
    const draw = (calm ? calmLight : warpLight)(element, element.clientWidth, element.clientHeight, Math.min(window.devicePixelRatio || 1, 2));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      draw(0);
      return;
    }
    let last = performance.now();
    let frame = requestAnimationFrame(function next(now: number) {
      draw(Math.min(Math.max(now - last, 0) / 1000, 0.05));
      last = now;
      frame = requestAnimationFrame(next);
    });
    return () => cancelAnimationFrame(frame);
  });

  return <canvas ref={setCanvas} className="absolute inset-0 size-full animate-in fade-in-0 duration-300 motion-reduce:animate-none" />;
}
