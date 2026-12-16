"use client";

import { useState } from "react";

import { useAttached } from "@/lib/hooks/use-attached";

const LONGEST_SIDE = 1920;

/** Draws the video's current picture into a JPEG file, no bigger than 1920 pixels on its longest side. */
function grabFrame(video: HTMLVideoElement, name: string): Promise<File | null> {
  const scale = Math.min(1, LONGEST_SIDE / Math.max(video.videoWidth, video.videoHeight, 1));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob ? new File([blob], `${name.replace(/\.[^.]+$/u, "") || "face"}.jpg`, { type: "image/jpeg" }) : null), "image/jpeg", 0.92);
  });
}

/**
 * Shows a face video with a slider to move through it. Wherever the slider
 * stops, that picture becomes the face, so the person chooses the moment their
 * face looks best instead of the app guessing.
 */
export function FramePicker({ video: source, onFrame }: { readonly video: File; readonly onFrame: (frame: File | null) => void }) {
  const [element, setElement] = useState<HTMLVideoElement | null>(null);
  const [length, setLength] = useState(0);
  const [at, setAt] = useState(0);

  useAttached(element, (video) => {
    const url = URL.createObjectURL(source);
    video.src = url;
    const ready = (): void => {
      setLength(video.duration);
      const start = Math.min(1, video.duration / 2);
      video.currentTime = start;
      setAt(start);
    };
    const seeked = (): void => void grabFrame(video, source.name).then(onFrame);
    const failed = (): void => onFrame(null);
    video.addEventListener("loadedmetadata", ready);
    video.addEventListener("seeked", seeked);
    video.addEventListener("error", failed);
    return () => {
      video.removeEventListener("loadedmetadata", ready);
      video.removeEventListener("seeked", seeked);
      video.removeEventListener("error", failed);
      URL.revokeObjectURL(url);
    };
  });

  return (
    <div className="flex flex-col gap-2">
      <video ref={setElement} muted playsInline preload="auto" className="aspect-video w-full rounded-xl bg-black object-contain" />
      <input
        type="range"
        aria-label="Pick the moment"
        min={0}
        max={length || 1}
        step={0.04}
        value={at}
        disabled={length === 0}
        onChange={(event) => {
          const next = Number(event.target.value);
          setAt(next);
          if (element) element.currentTime = next;
        }}
        className="w-full accent-primary"
      />
      <p className="text-xs text-ink-soft">Slide to the moment your face is clear and looking at the camera.</p>
    </div>
  );
}
