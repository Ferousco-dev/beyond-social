"use client";

import { useRef, useState, type ReactNode } from "react";

import { type LibraryAsset } from "@/features/asset-library/types";
import { type SentScene } from "@/features/generate-form/sent-scene";
import { PickedMedia } from "@/features/new-video/components/picked-media";
import { useLoad } from "@/lib/hooks/use-load";
import { useTimeout } from "@/lib/hooks/use-timers";
import { previewScene } from "@/lib/parallel-calls/calls";
import { cn } from "@/lib/utils";

import { piecesOfPrompt } from "../sent-text";

const TYPING_MS = 350;

type Sent = NonNullable<Awaited<ReturnType<typeof previewScene>>>;

/** Everything one clip sends to the video model, read from the server that sends it: the files in order, then the whole prompt. The movement copied from a reference is left out: it is ours to handle, not theirs to read. */
export function SentPanel({ id, scene, assets, own, number }: { id: string; scene: SentScene; assets: readonly LibraryAsset[]; own: readonly string[]; number: number }): ReactNode {
  const key = JSON.stringify(scene);
  const [asked, setAsked] = useState({ key, scene });
  useTimeout(() => setAsked({ key, scene }), asked.key === key ? null : TYPING_MS, key);
  const loaded = useLoad(() => previewScene(asked.scene), asked.key);
  const last = useRef<{ readonly sent: Sent; readonly own: readonly string[] } | null>(null);
  const current = asked.key === key && loaded.status === "done";
  if (current && loaded.value) last.current = { sent: loaded.value, own };
  const failed = asked.key === key && (loaded.status === "failed" || (loaded.status === "done" && loaded.value === null));

  if (failed) {
    return (
      <p id={id} role="alert" className="mt-3 text-sm text-destructive">
        This could not be shown. Check the line and try again.
      </p>
    );
  }
  if (!last.current) return <div id={id} role="status" aria-label="Loading" className="mt-3 h-64 animate-pulse rounded-2xl bg-cloud motion-reduce:animate-none" />;

  const { sent, own: marked } = last.current;
  const files = [
    ...sent.image_media_ids.map((mediaId, index) => ({ mediaId, name: `Image ${index + 1}` })),
    ...(sent.voice_media_id === "" ? [] : [{ mediaId: sent.voice_media_id, name: "Audio 1" }]),
  ];
  const facts = [sent.resolution, sent.aspect_ratio, `${sent.seconds}s`, sent.sound ? "Sound on" : "No sound"].filter((fact) => fact !== "");

  return (
    <section id={id} aria-label={`Sent for line ${number}`} aria-busy={!current} className={cn("mt-3 rounded-2xl bg-cloud p-4 transition-opacity", !current && "opacity-60")}>
      <ul className="flex flex-wrap gap-3">
        {files.map(({ mediaId, name }) => {
          const asset = assets.find((each) => each.media_id === mediaId);
          return (
            <li key={name} className="w-16" title={asset?.label}>
              <span className="relative block size-16 overflow-hidden rounded-xl bg-ink/10">{asset ? <PickedMedia asset={asset} /> : null}</span>
              <span className="mt-1 block text-xs text-ink-soft">{name}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 whitespace-pre-line break-words text-sm leading-6 text-ink-soft">
        {piecesOfPrompt(sent.prompt, marked).map((piece, index) =>
          piece.own ? (
            <mark key={index} className="bg-transparent font-semibold text-ink">
              {piece.text}
            </mark>
          ) : (
            piece.text
          ),
        )}
      </p>
      <p className="mt-4 text-xs tabular-nums text-ink-soft">{facts.join("  ·  ")}</p>
    </section>
  );
}
