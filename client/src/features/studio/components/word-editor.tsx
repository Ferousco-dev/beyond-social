"use client";

import { useState } from "react";

import { Minus, PenSquare, Plus, Trash2 } from "@/components/icons";
import { Select } from "@/components/ui/select";

import { START_TEXT } from "../core/add-text.ts";
import { CAPTION_ANIMATIONS, type CaptionAnimation } from "../core/caption-look.ts";
import { endOf, locate } from "../core/find.ts";
import { deleteItem, restyleWords, updateItem } from "../core/ops.ts";
import { type Item } from "../core/types.ts";
import { clamp } from "../lib/format";
import { plainFont } from "../lib/draw-caption";
import { selectProject, useStudio } from "../store/editor-store";

type Words = Extract<Item, { kind: "text" | "caption" }>;

/** Where the video sits inside the preview, in page pixels. */
export interface VideoBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

const EFFECT_LABEL: Record<CaptionAnimation, string> = { pop: "Pop", bounce: "Bounce", slide: "Slide", fade: "Fade", type: "Type", none: "No effect" };
const EFFECTS = CAPTION_ANIMATIONS.map((value) => ({ value, label: EFFECT_LABEL[value] }));
const TOOL = "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-cloud focus-visible:bg-cloud focus-visible:text-ink focus-visible:outline-none [&_svg]:size-4";
const SWATCH =
  "size-5 cursor-pointer appearance-none overflow-hidden rounded-full border border-ink-soft bg-transparent p-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:rounded-full [&::-webkit-color-swatch]:border-0 [&::-moz-color-swatch]:rounded-full [&::-moz-color-swatch]:border-0";

function restyle(item: Words, style: Record<string, unknown>): void {
  useStudio.getState().edit((p) => restyleWords(p, item.id, style), `${item.id}:words:${Object.keys(style).join(",")}`);
}

function remove(id: string): void {
  const store = useStudio.getState();
  store.edit((p) => deleteItem(p, id));
  store.select(null);
}

/** The words picked on the video: typed in place, with their colour, size and effect beside them. */
export function WordEditor({ video }: { video: VideoBox }) {
  const project = useStudio(selectProject);
  const selection = useStudio((s) => s.selection);
  const typing = useStudio((s) => s.typingOn === s.selection);
  const shown = useStudio((s) => {
    const item = selection ? locate(s.history.present, selection)?.item : undefined;
    return item !== undefined && !s.playing && s.currentTime >= item.start && s.currentTime < endOf(item);
  });
  const item = selection ? locate(project, selection)?.item : undefined;
  if (!shown || (item?.kind !== "text" && item?.kind !== "caption")) return null;
  return (
    <>
      {typing ? <Typing key={item.id} item={item} video={video} projectHeight={project.height} /> : null}
      <Tools item={item} />
    </>
  );
}

function Tools({ item }: { item: Words }) {
  const { style } = item;
  const effect = style.animation ?? (style.preset === "pop" ? "pop" : "none");
  const pick = (animation: string): void => {
    restyle(item, { animation });
    const store = useStudio.getState();
    store.seek(item.start);
    store.setPlaying(true);
  };
  return (
    <div data-word-tools="" role="toolbar" aria-label="Edit these words" className={`absolute left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-hairline bg-paper p-1 shadow-lg ${style.y >= 0.5 ? "top-2" : "bottom-2"}`}>
      <button type="button" aria-label="Edit words" title="Edit words" className={TOOL} onClick={() => useStudio.getState().typeOn(item.id)}>
        <PenSquare aria-hidden />
      </button>
      <label title="Colour" className={TOOL}>
        <input type="color" aria-label="Colour" value={style.color} onChange={(e) => restyle(item, { color: e.target.value })} className={SWATCH} />
      </label>
      <button type="button" aria-label="Smaller" title="Smaller" className={TOOL} onClick={() => restyle(item, { size: clamp(style.size - 8, 24, 160) })}>
        <Minus aria-hidden />
      </button>
      <button type="button" aria-label="Bigger" title="Bigger" className={TOOL} onClick={() => restyle(item, { size: clamp(style.size + 8, 24, 160) })}>
        <Plus aria-hidden />
      </button>
      <Select aria-label="Effect" options={EFFECTS} value={effect} onValueChange={pick} className="h-8 w-28 rounded-full border-0 px-2.5" />
      <button type="button" aria-label="Delete" title="Delete" className={TOOL} onClick={() => remove(item.id)}>
        <Trash2 aria-hidden />
      </button>
    </div>
  );
}

function Typing({ item, video, projectHeight }: { item: Words; video: VideoBox; projectHeight: number }) {
  const { style } = item;
  const [first] = useState(item.text);
  const [emptied, setEmptied] = useState(false);
  const write = (text: string): void => void useStudio.getState().edit((p) => updateItem(p, item.id, { text }), `${item.id}:text`);
  /** Words cleared, or never typed, leave the video. They are put back first, so one Undo brings them whole. */
  const finish = (toTools: boolean): void => {
    const store = useStudio.getState();
    if (store.typingOn === item.id) store.typeOn(null);
    if (!locate(store.history.present, item.id)) return;
    if (emptied) {
      if (item.text !== first) write(first);
      remove(item.id);
    } else if (item.kind === "text" && item.text === START_TEXT && !toTools) remove(item.id);
  };
  return (
    <textarea
      autoFocus
      rows={1}
      maxLength={500}
      aria-label="Words on the video"
      value={emptied ? "" : item.text}
      onFocus={(e) => e.target.select()}
      onBlur={(e) => finish(e.relatedTarget?.closest("[data-word-tools]") != null || document.querySelector("[data-word-tools]:active") !== null)}
      onChange={(e) => {
        const text = e.target.value.replaceAll("\n", " ");
        setEmptied(text.trim() === "");
        if (text.trim() !== "") write(text);
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing || (e.key !== "Enter" && e.key !== "Escape")) return;
        e.preventDefault();
        e.currentTarget.blur();
      }}
      className="absolute z-10 min-w-16 resize-none overflow-y-auto rounded-md border border-dashed border-paper bg-ink/60 px-2 py-1 text-center leading-tight outline-none [field-sizing:content]"
      style={{
        left: video.left + (style.x ?? 0.5) * video.width,
        top: video.top + style.y * video.height,
        transform: `translate(${-(style.x ?? 0.5) * 100}%, ${-style.y * 100}%)`,
        maxWidth: video.width * 0.95,
        maxHeight: video.height,
        font: plainFont(style, Math.max(12, style.size * (video.height / projectHeight))),
        color: style.color,
        textTransform: style.uppercase ? "uppercase" : undefined,
      }}
    />
  );
}
