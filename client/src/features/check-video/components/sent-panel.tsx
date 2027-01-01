"use client";

import { useRef, useState, type ReactNode } from "react";

import { PenSquare } from "@/components/icons";
import { type LibraryAsset } from "@/features/asset-library/types";
import { MAX_WAY_CHARS } from "@/features/generate-form/review-plan";
import { type SentScene } from "@/features/generate-form/sent-scene";
import { PickedMedia } from "@/features/new-video/components/picked-media";
import { useLoad } from "@/lib/hooks/use-load";
import { useTimeout } from "@/lib/hooks/use-timers";
import { previewScene } from "@/lib/parallel-calls/calls";
import { cn } from "@/lib/utils";

import { piecesOfPrompt } from "../sent-text";
import { personAngles, PLACE_ANGLES, type Ways } from "../ways";

const TYPING_MS = 350;

/** Goes back to how the reference films this moment. */
const LIKE_VIDEO = { name: "Like the video", camera: undefined };

type Sent = NonNullable<Awaited<ReturnType<typeof previewScene>>>;

/** One part of the instructions, in ours until the person types their own. */
function WayBox({ name, number, value, ours, disabled, onType }: { name: string; number: number; value: string | undefined; ours: string; disabled: boolean; onType: (typed: string) => void }): ReactNode {
  const [emptied, setEmptied] = useState(false);
  return (
    <label className="block cursor-text rounded-2xl border border-hairline bg-paper px-3.5 py-2.5 transition-colors hover:border-ink-soft focus-within:border-primary focus-within:ring-1 focus-within:ring-primary">
      <span className="flex items-center justify-between text-xs font-medium text-ink-soft">
        {name}
        <PenSquare className="size-3.5" aria-hidden />
      </span>
      <textarea
        value={value ?? (emptied ? "" : ours)}
        onChange={(event) => {
          const typed = event.target.value.replace(/\n/gu, " ");
          setEmptied(typed.trim() === "");
          onType(typed);
        }}
        onBlur={() => setEmptied(false)}
        disabled={disabled}
        rows={1}
        maxLength={MAX_WAY_CHARS}
        aria-label={`${name} on line ${number}`}
        className="mt-0.5 block w-full resize-none bg-transparent text-sm leading-5 text-ink field-sizing-content focus:outline-none focus-visible:outline-none"
      />
    </label>
  );
}

/** Everything one clip sends to the video model, read from the server that sends it: the files in order, then the whole prompt. The movement copied from a reference is left out: it is ours to handle, not theirs to read. */
export function SentPanel({ id, scene, assets, own, ways, likeVideo, disabled, onWay, onEveryLine, number }: { id: string; scene: SentScene; assets: readonly LibraryAsset[]; own: readonly string[]; ways: Ways; likeVideo: boolean; disabled: boolean; onWay: (way: Ways) => void; onEveryLine: (() => void) | null; number: number }): ReactNode {
  const key = JSON.stringify(scene);
  const [asked, setAsked] = useState({ key, scene });
  useTimeout(() => setAsked({ key, scene }), asked.key === key ? null : TYPING_MS, key);
  const loaded = useLoad(() => previewScene(asked.scene), asked.key);
  const last = useRef<{ readonly sent: Sent; readonly own: readonly string[] } | null>(null);
  const current = asked.key === key && loaded.status === "done";
  if (current && loaded.value) last.current = { sent: loaded.value, own };
  const failed = asked.key === key && (loaded.status === "failed" || (loaded.status === "done" && loaded.value === null));

  if (failed && !last.current) {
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
  const angles = scene.onScreen === "person" ? personAngles(scene.filmedBy === "self") : PLACE_ANGLES;
  const typed = ways.camera !== undefined || ways.manner !== undefined;
  const facts = [sent.resolution, sent.aspect_ratio, `${sent.seconds}s`, sent.sound ? "Sound on" : "No sound"].filter((fact) => fact !== "");

  return (
    <section id={id} aria-label={`Sent for line ${number}`} aria-busy={!current} className={cn("mt-3 rounded-2xl bg-cloud p-4 transition-opacity", !current && "opacity-60")}>
      <div role="group" aria-label={`Camera angle on line ${number}`} className="flex flex-wrap gap-2">
        {[...(likeVideo ? [LIKE_VIDEO] : []), ...angles].map(({ name, camera }) => (
          <button key={name} type="button" disabled={disabled} aria-pressed={ways.camera === camera} onClick={() => onWay({ camera })} className={cn("h-9 cursor-pointer rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary", ways.camera === camera ? "border-primary bg-primary/10 text-primary" : "border-hairline bg-paper text-ink hover:border-ink-soft")}>
            {name}
          </button>
        ))}
      </div>
      <div className="mt-3 grid gap-2">
        <WayBox name="Camera" number={number} value={ways.camera} ours={sent.camera} disabled={disabled} onType={(camera) => onWay({ camera })} />
        {scene.onScreen === "person" ? <WayBox name="How they talk" number={number} value={ways.manner} ours={sent.manner} disabled={disabled} onType={(manner) => onWay({ manner })} /> : null}
      </div>
      {typed ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {onEveryLine ? (
            <button type="button" disabled={disabled} onClick={onEveryLine} className="btn btn-secondary btn-sm">
              {scene.onScreen === "person" ? "Use wherever they are seen" : "Use on every place"}
            </button>
          ) : null}
          <button type="button" disabled={disabled} onClick={() => onWay({ camera: undefined, manner: undefined })} className="btn btn-ghost btn-sm">
            Reset
          </button>
        </div>
      ) : null}
      {failed ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          This could not be shown. Check the line and try again.
        </p>
      ) : null}
      <h3 className="mt-5 text-xs font-medium text-ink-soft">Everything sent</h3>
      <ul className="mt-2 flex flex-wrap gap-3">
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
