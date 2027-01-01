import { z } from "zod";

import { DEFAULT_MUSIC_VOLUME, currentMusic, setBackgroundMusic } from "./music.ts";
import { addItem, setTransition, splitItem, updateItem } from "./ops.ts";
import { songNamed, songSrc } from "./ready-music.ts";
import { closeGaps, cutOut, duplicateClip, moveClip, placeScene, removeClip, scenesOf, speedClip, trimClip } from "./scenes.ts";
import { locate } from "./find.ts";
import { colourWords } from "./key-words.ts";
import { MAX_SCENE_SECONDS, MIN_SCENE_SECONDS, secondsToSay } from "./scene-words.ts";
import { CAPTION_PRESETS, TRANSITIONS, type CaptionPreset, type Project, type Result } from "./types.ts";

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

/** What the server sends back. Fields an operation does not use arrive as 0 or empty. */
export const operationSchema = z.object({
  op: z.enum(["add_text", "update_text", "delete_item", "split_item", "trim_item", "move_item", "set_volume", "seek", "set_caption_style", "watch_clip", "next_scene", "set_speed", "remake_scene", "set_caption_preset", "emphasize_words", "move_scene", "cut_out", "duplicate_item", "close_gaps", "set_transition", "make_captions", "add_music"]),
  item_id: z.string(),
  text: z.string(),
  at: z.number(),
  start: z.number(),
  duration: z.number(),
  edge: z.string(),
  volume: z.number(),
  color: z.string(),
  size: z.number(),
  y: z.number(),
  speed: z.number(),
  /** Every word spoken in a new or remade scene, and whether the person is seen saying them. */
  says: z.string().default(""),
  on_camera: z.boolean().default(false),
});
export type Operation = z.infer<typeof operationSchema>;

/** A clip to be made once the person agrees to its price. */
export interface SceneRequest {
  readonly prompt: string;
  readonly seconds: number;
  /** The length first asked for, which the words can stretch and give back. */
  readonly asked?: number;
  /** Every word spoken in it. Empty is a clip with nobody talking. */
  readonly says: string;
  /** The person is seen saying the words. Left out, a clip made again keeps the way it was. */
  readonly onCamera?: boolean;
  /** The clip on the timeline it takes the place of. */
  readonly replaces?: string;
}

/** Things the assistant asked for that are not edits: they need the server and, for a new scene, the user's say-so. */
export type Request =
  | { readonly kind: "watch"; readonly itemId: string }
  | { readonly kind: "captions" }
  | ({ readonly kind: "scene" } & SceneRequest);

export interface Applied {
  readonly project: Project;
  /** Where the playhead should go, when the assistant asked to show something. */
  readonly seek: number | null;
  readonly applied: number;
  readonly requests: readonly Request[];
  readonly failures: readonly string[];
}

const NEW_TEXT_SECONDS = 3;

function applyOne(project: Project, op: Operation, newId: () => string): Result<Project> | { seek: number } | { request: Request } {
  switch (op.op) {
    case "add_text": {
      const track = project.tracks.find((t) => t.kind === "text");
      return addItem(project, track?.id ?? "text", {
        kind: "text", id: newId(), start: Math.max(0, op.start), duration: op.duration > 0 ? op.duration : NEW_TEXT_SECONDS,
        text: op.text || "Text", style: { color: "#ffffff", size: 64, y: 0.8 },
      });
    }
    case "update_text":
      return updateItem(project, op.item_id, { text: op.text });
    case "delete_item":
      return removeClip(project, op.item_id);
    case "split_item":
      return splitItem(project, op.item_id, op.at, newId());
    case "trim_item":
      return op.edge === "start" || op.edge === "end" ? trimClip(project, op.item_id, op.edge, op.at) : { ok: false, error: "Trim needs the start or the end." };
    case "move_item":
      return moveClip(project, op.item_id, op.start);
    case "set_volume":
      return updateItem(project, op.item_id, { volume: Math.min(1, op.volume) });
    case "seek":
      return { seek: Math.max(0, op.at) };
    case "watch_clip": {
      const found = locate(project, op.item_id);
      return found && found.item.kind === "video" ? { request: { kind: "watch", itemId: op.item_id } } : { ok: false, error: "That is not a clip I can watch." };
    }
    case "set_speed":
      return speedClip(project, op.item_id, op.speed);
    case "move_scene":
      return placeScene(project, op.item_id, Math.round(op.at) - 1);
    case "cut_out":
      return cutOut(project, Math.max(0, op.start), Math.max(0, op.start) + op.duration, newId);
    case "duplicate_item":
      return duplicateClip(project, op.item_id, newId);
    case "close_gaps":
      return closeGaps(project);
    case "set_transition":
      return joinWith(project, op.item_id, op.text.trim().toLowerCase(), op.duration);
    case "make_captions":
      return { request: { kind: "captions" } };
    case "add_music": {
      const song = songNamed(op.text);
      if (!song) return { ok: false, error: "That song is not one of the ready-made ones." };
      if (scenesOf(project).length === 0) return { ok: false, error: "Add a clip first, so the music has a video to sit under." };
      const volume = op.volume > 0 ? Math.min(1, op.volume) : (currentMusic(project)?.volume ?? DEFAULT_MUSIC_VOLUME);
      return setBackgroundMusic(project, { src: songSrc(song), seconds: song.seconds, volume }, newId);
    }
    case "next_scene": {
      const asked = Math.round(op.duration);
      if (!op.text.trim() || asked > MAX_SCENE_SECONDS || (asked < MIN_SCENE_SECONDS && op.says.trim() === "")) return { ok: false, error: "A new scene needs a description and 3 to 15 seconds." };
      return { request: { kind: "scene", prompt: op.text.trim(), seconds: secondsToSay(op.says, asked), asked, says: op.says.trim(), onCamera: op.on_camera } };
    }
    case "remake_scene": {
      const found = locate(project, op.item_id);
      if (!found || found.item.kind !== "video") return { ok: false, error: "That is not a clip I can make again." };
      if (!op.text.trim()) return { ok: false, error: "Making a scene again needs a description of it." };
      if (found.item.duration < MIN_SCENE_SECONDS) return { ok: false, error: "That clip is under 3 seconds, too short to make again." };
      return { request: { kind: "scene", prompt: op.text.trim(), seconds: Math.min(MAX_SCENE_SECONDS, Math.floor(found.item.duration)), says: op.says.trim(), onCamera: op.on_camera, replaces: op.item_id } };
    }
    case "set_caption_preset": {
      const preset = op.text.trim().toLowerCase();
      if (!isPreset(preset)) return { ok: false, error: "That caption look does not exist." };
      return restyleCaptions(project, op.item_id, (style) => ({ ...style, preset }));
    }
    case "emphasize_words": {
      if (!hex.safeParse(op.color).success || !op.text.trim()) return { ok: false, error: "Colouring words needs the words and a colour." };
      return restyleCaptions(project, "", (style) => ({ ...style, keywords: colourWords(style.keywords, op.text, op.color) }));
    }
    case "set_caption_style": {
      const found = locate(project, op.item_id);
      if (!found || (found.item.kind !== "caption" && found.item.kind !== "text")) return { ok: false, error: "That is not text or a caption." };
      const style = { ...found.item.style };
      if (hex.safeParse(op.color).success) style.color = op.color;
      if (op.size > 0) style.size = op.size;
      if (op.y > 0) style.y = op.y;
      return updateItem(project, op.item_id, { style });
    }
  }
}

/**
 * Applies the assistant's operations in order. One that cannot be done is
 * reported and skipped; the rest still apply, so a single bad id does not throw
 * away a whole answer. The caller commits the result as one undo step.
 */
export function applyOperations(start: Project, operations: readonly Operation[], newId: () => string): Applied {
  let project = start;
  let seek: number | null = null;
  let applied = 0;
  const requests: Request[] = [];
  const failures: string[] = [];
  for (const op of operations) {
    const result = applyOne(project, op, newId);
    if ("request" in result) {
      requests.push(result.request);
      applied += 1;
    } else if ("seek" in result) {
      seek = result.seek;
      applied += 1;
    } else if (result.ok) {
      project = result.value;
      applied += 1;
    } else failures.push(result.error);
  }
  return { project, seek, applied, requests, failures };
}

const TRANSITION_SECONDS = 0.5;

/** Sets how one scene comes in, or every scene after the first when no id is given. "none" takes it off. */
function joinWith(project: Project, itemId: string, name: string, seconds: number): Result<Project> {
  const type = TRANSITIONS.find((candidate) => candidate === name);
  if (!type && name !== "none") return { ok: false, error: "That transition does not exist." };
  const ids = itemId ? [itemId] : scenesOf(project).slice(1).map((scene) => scene.id);
  if (ids.length === 0) return { ok: false, error: "A transition needs two scenes to sit between." };
  let next: Result<Project> = { ok: true, value: project };
  for (const id of ids) {
    if (!next.ok) return next;
    next = setTransition(next.value, id, type ? { type, duration: seconds > 0 ? Math.min(3, Math.max(0.1, seconds)) : TRANSITION_SECONDS } : null);
  }
  return next;
}

function isPreset(value: string): value is CaptionPreset {
  return (CAPTION_PRESETS as readonly string[]).includes(value);
}

type CaptionStyleOf = Extract<Project["tracks"][number]["items"][number], { kind: "caption" }>["style"];

/** Changes the style of one caption, or of every caption when no id is given. */
function restyleCaptions(project: Project, itemId: string, change: (style: CaptionStyleOf) => CaptionStyleOf): Result<Project> {
  const ids = project.tracks.flatMap((track) => track.items.filter((item) => item.kind === "caption" && (itemId === "" || item.id === itemId)).map((item) => item.id));
  if (ids.length === 0) return { ok: false, error: itemId === "" ? "There are no captions yet." : "That is not a caption." };
  let next = project;
  for (const id of ids) {
    const found = locate(next, id);
    if (!found || found.item.kind !== "caption") continue;
    const result = updateItem(next, id, { style: change(found.item.style) });
    if (!result.ok) return result;
    next = result.value;
  }
  return { ok: true, value: next };
}
