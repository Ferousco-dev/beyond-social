"use client";

import { Eye, EyeOff, Maximize2, Mic, MoveHorizontal, MoveVertical, Palette, SlidersHorizontal, Type, Volume2 } from "@/components/icons";

import { useState } from "react";

import { MAX_BUBBLE_SIZE, MIN_BUBBLE_SIZE, bubbleOf, setBubbles, withBubble, type Bubble } from "../../core/bubble.ts";
import { locate } from "../../core/find.ts";
import { updateItem } from "../../core/ops.ts";
import { setSceneSpeed } from "../../core/scenes.ts";
import { KEY_WORD_COLOURS, toggleKeyWord } from "../../core/key-words.ts";
import { sayRequest } from "../../core/say-this.ts";
import { type Item } from "../../core/types.ts";
import { formatTimecode } from "../../lib/format";
import { askToSay } from "../../lib/say-this-bus";
import { selectProject, useStudio } from "../../store/editor-store";
import { FontGrid, KeyWordPills } from "./caption-look-fields";
import { INPUT } from "./field";
import { Section, SliderRow } from "./slider-row";
import { SpeedField } from "./speed-field";

/** A round dot of the chosen colour. The browser's own grey frame and inner border are switched off. */
const SWATCH =
  "size-7 shrink-0 cursor-pointer appearance-none overflow-hidden rounded-full border border-hairline bg-transparent p-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:rounded-full [&::-webkit-color-swatch]:border-0 [&::-moz-color-swatch]:rounded-full [&::-moz-color-swatch]:border-0";

function change(id: string, patch: Record<string, unknown>): void {
  useStudio.getState().edit((p) => updateItem(p, id, patch), `${id}:${Object.keys(patch).join(",")}`);
}

/** The circle a video sits in over the main video: shown or hidden, its size and where it sits. */
function BubbleFields({ id, bubble }: { id: string; bubble: Bubble }) {
  const set = (patch: Partial<Bubble>): void => {
    useStudio.getState().edit((p) => setBubbles(p, id, withBubble(bubble, patch)), `${id}:bubble:${Object.keys(patch).join(",")}`);
  };
  const hidden = bubble.hidden === true;
  const Icon = hidden ? EyeOff : Eye;
  return (
    <Section title="Bubble">
      <button
        type="button"
        aria-pressed={!hidden}
        onClick={() => set({ hidden: !hidden })}
        className="flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-hairline bg-canvas text-sm font-medium text-ink hover:bg-cloud"
      >
        <Icon className="size-4" aria-hidden />
        {hidden ? "Show on video" : "Hide from video"}
      </button>
      <SliderRow label="Size" Icon={Maximize2} unit="%" min={MIN_BUBBLE_SIZE * 100} max={MAX_BUBBLE_SIZE * 100} value={Math.round(bubble.size * 100)} disabled={hidden} onChange={(v) => set({ size: v / 100 })} />
      <SliderRow label="Across" Icon={MoveHorizontal} unit="%" min={2} max={98} value={Math.round(bubble.x * 100)} disabled={hidden} onChange={(v) => set({ x: v / 100 })} />
      <SliderRow label="Down" Icon={MoveVertical} unit="%" min={2} max={98} value={Math.round(bubble.y * 100)} disabled={hidden} onChange={(v) => set({ y: v / 100 })} />
    </Section>
  );
}

/**
 * Shown once a caption's words are changed: the clip still says the old ones.
 * Pressing it spends nothing; the chat shows the cost and waits for a yes.
 */
function SayThis({ id, text }: { id: string; text: string }) {
  const [said, setSaid] = useState(text);
  const [error, setError] = useState<string | null>(null);
  if (text.trim() === said.trim()) return null;
  const ask = (): void => {
    const request = sayRequest(useStudio.getState().history.present, id);
    if (!request.ok) return setError(request.error);
    setError(null);
    setSaid(text);
    askToSay(request.value);
  };
  return (
    <div className="space-y-1.5">
      <button type="button" onClick={ask} className="btn btn-primary btn-sm w-full">
        <Mic className="size-3.5" aria-hidden />
        Say this
      </button>
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

function Fields({ item, bubble }: { item: Item; bubble: Bubble | undefined }) {
  switch (item.kind) {
    case "caption":
    case "text":
      return (
        <>
          <Section title="Text">
            <textarea
              value={item.text}
              maxLength={500}
              rows={3}
              aria-label="Text"
              onChange={(e) => change(item.id, { text: e.target.value })}
              className={`${INPUT} h-auto py-2`}
            />
            {item.kind === "caption" ? <SayThis key={item.id} id={item.id} text={item.text} /> : null}
            <label className="flex items-center gap-3" title="Colour">
              <Palette className="size-4 shrink-0 text-ink-soft" aria-hidden />
              <input type="color" aria-label="Caption colour" value={item.style.color} onChange={(e) => change(item.id, { style: { ...item.style, color: e.target.value } })} className={SWATCH} />
              <span className="font-mono text-xs uppercase text-ink">{item.style.color}</span>
            </label>
          </Section>
          <Section title="Key words">
            <KeyWordPills
              text={item.text}
              keywords={item.style.keywords}
              onToggle={(word) => change(item.id, { style: { ...item.style, keywords: toggleKeyWord(item.style.keywords, word, item.style.highlight ?? KEY_WORD_COLOURS[3]) } })}
            />
          </Section>
          <Section title="Font">
            <FontGrid label="Font" value={item.style.font} onPick={(font) => change(item.id, { style: { ...item.style, font } })} />
          </Section>
          <Section title="Layout">
            <SliderRow label="Size" Icon={Type} min={24} max={160} value={item.style.size} onChange={(v) => change(item.id, { style: { ...item.style, size: v } })} />
            <SliderRow label="Across" Icon={MoveHorizontal} unit="%" min={5} max={95} value={Math.round((item.style.x ?? 0.5) * 100)} onChange={(v) => change(item.id, { style: { ...item.style, x: v / 100 } })} />
            <SliderRow label="Down" Icon={MoveVertical} unit="%" min={5} max={95} value={Math.round(item.style.y * 100)} onChange={(v) => change(item.id, { style: { ...item.style, y: v / 100 } })} />
          </Section>
        </>
      );
    case "image":
      return (
        <Section title="Basic">
          <SliderRow label="Size" Icon={Maximize2} unit="%" min={5} max={200} value={Math.round(item.scale * 100)} onChange={(v) => change(item.id, { scale: v / 100 })} />
        </Section>
      );
    default:
      if (item.kind !== "video" && item.kind !== "audio") return null;
      return (
        <>
          {bubble ? <BubbleFields id={item.id} bubble={bubble} /> : null}
          <Section title="Basic" onReset={() => change(item.id, { volume: 1 })}>
            <SliderRow label="Volume" Icon={Volume2} unit="%" min={0} max={100} value={Math.round(Math.min(1, item.volume) * 100)} onChange={(v) => change(item.id, { volume: v / 100 })} />
          </Section>
          <Section title="Speed" onReset={() => useStudio.getState().edit((p) => setSceneSpeed(p, item.id, 1))}>
            <SpeedField item={item} />
          </Section>
        </>
      );
  }
}

export function InspectorPanel() {
  const project = useStudio(selectProject);
  const selection = useStudio((s) => s.selection);
  const located = selection ? locate(project, selection) : null;
  const item = located?.item;

  if (!item) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
        <SlidersHorizontal className="size-8 text-ink-soft" strokeWidth={1} aria-hidden />
        <p className="text-sm font-medium text-ink">Nothing selected</p>
        <p className="text-xs text-ink-soft">Pick something on the timeline to edit it.</p>
      </div>
    );
  }
  return (
    <div className="space-y-4 p-4">
      <p className="font-mono text-xs text-ink-soft">
        {formatTimecode(item.start)} · {item.duration.toFixed(1)}s
      </p>
      <Fields item={item} bubble={located ? bubbleOf(located.track, item) : undefined} />
    </div>
  );
}
