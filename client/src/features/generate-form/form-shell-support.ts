import { attachmentKey } from "./attachments.ts";
import type { ExtrasState } from "./quick-form";
import type { ScriptStore } from "./script-cache";
import type { GenerateFormValues } from "./types";

export const IDEA_KEY = "bs:own-idea";
export const QUICK_KEY = "bs:quick-start";
/** Where written scripts are kept for a while, or nothing when the browser blocks storage. */
export function scriptStore(): ScriptStore {
  try {
    return window.sessionStorage;
  } catch {
    return { getItem: () => null, setItem: () => undefined };
  }
}

/** What the script is written from: the idea (or, for older drafts, the title and goal), any extras, and the attached files. */
export function scriptSource(values: GenerateFormValues): string {
  const idea = (values.idea || [values.title, values.objective].filter(Boolean).join(". ")).trim();
  return [idea, values.extras.trim() ? `Extras: ${values.extras.trim()}` : "", attachmentKey(values.attachments)].filter(Boolean).join("\n\n");
}

/** The key a written script is kept under: the same idea with another kind of hook is another script. */
export function cacheSource(source: string, hookKind: string, seriesId = ""): string {
  const hooked = hookKind ? `${source}\n\nHook: ${hookKind}` : source;
  return seriesId ? `${hooked}\n\nSeries: ${seriesId}` : hooked;
}

/** How long after the last length tap the script is rewritten for it. */
export const REFIT_DELAY_MS = 700;

export interface AvatarPack {
  readonly face?: string;
  readonly voice?: string;
  readonly product?: string;
  readonly environment?: string;
  /** Every place of a video started from a group on Assets, in order. */
  readonly places?: readonly string[];
  /** The shape picked in the box. */
  readonly ratio?: GenerateFormValues["aspectRatio"];
}

export function readJSON<T>(key: string): T | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** Takes a one-time hand-off out of storage, so it cannot reappear on a later visit. */
export function removeKey(key: string): void {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    return;
  }
}

/** What the AI is asked when the idea changed or extras were added, keeping the person's script unless told otherwise. */
export function refinePrompt(values: GenerateFormValues): string {
  const script = [
    values.hook.trim() ? `Opening: ${values.hook.trim()}` : "",
    values.scenes.trim() ? `Scenes: ${values.scenes.trim()}` : "",
    values.dialogue.trim() ? `Said: ${values.dialogue.trim()}` : "",
  ].filter(Boolean);
  return [
    values.idea.trim(),
    values.extras.trim() ? `Extras: ${values.extras.trim()}` : "",
    script.length > 0 ? `Keep this script unless the idea or extras ask for a change.\n${script.join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Whether the words in Extras are still waiting for the AI or already in the script. */
export function extrasState(typed: string, applied: string): ExtrasState {
  const now = typed.trim();
  if (now === "") return "empty";
  return now === applied ? "added" : "waiting";
}

/**
 * What the video is about. The idea comes from New Video; with none (an old
 * draft, a reference that gave no summary), the script itself says it.
 */
export function ideaOf(values: Pick<GenerateFormValues, "idea" | "title" | "objective" | "hook" | "scenes" | "dialogue">): string {
  const given = values.idea.trim() || [values.title, values.objective].filter(Boolean).join(". ").trim();
  if (given !== "") return given;
  return [values.hook, values.scenes, values.dialogue].map((part) => part.trim()).filter(Boolean).join("\n");
}
