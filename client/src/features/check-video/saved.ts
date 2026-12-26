import { DRAFT_KEY, draftSummary, readDraft } from "@/features/generate-form/draft";
import { IDEA_KEY, QUICK_KEY, readJSON, removeKey, type AvatarPack } from "@/features/generate-form/form-shell-support";
import { EMPTY_FORM, type GenerateFormValues } from "@/features/generate-form/types";
import { AVATAR_PACK_KEY, type OwnIdea } from "@/features/new-video/handoff";

import { type Copied } from "./copy-reference";
import { type CheckLine } from "./lines";

export type AskReference = NonNullable<OwnIdea["reference"]>;

export interface CheckAsk {
  /** Everything the script is written from. */
  readonly idea: string;
  /** The length the person picked. Absent on Auto. */
  readonly seconds?: number;
  readonly pack: AvatarPack & { readonly name?: string };
  /** Names this script, so a refresh while it is written gets the same one and pays once. */
  readonly key?: string;
  /** The video to copy, or null when that step was skipped. Absent until the person has chosen. */
  readonly reference?: AskReference | null;
}

/** A video being checked, kept with the unfinished video so a reload or a later visit carries on. */
export interface CheckDraft extends GenerateFormValues {
  readonly check: { readonly ask: CheckAsk; readonly lines: readonly CheckLine[] | null; readonly copied?: Copied | null };
}

/** The video being checked in this browser, or null when the unfinished one is of another kind. */
export function savedCheck(): CheckDraft | null {
  const draft = readDraft<Partial<CheckDraft>>(DRAFT_KEY);
  return draft?.check?.ask?.pack ? { ...EMPTY_FORM, ...draft, check: draft.check } : null;
}

function waiting(): { readonly idea: OwnIdea; readonly pack: CheckAsk["pack"] } | null {
  const idea = readJSON<OwnIdea>(IDEA_KEY);
  const pack = readJSON<CheckAsk["pack"]>(AVATAR_PACK_KEY);
  return readJSON<boolean>(QUICK_KEY) && idea && pack ? { idea, pack } : null;
}

/**
 * What this visit is for: checking a video just sent from New Video or left
 * half checked, the full form for one that copies a video or was started
 * before, or nothing, when there is no video to work on.
 */
export function arrival(): "check" | "form" | "nothing" {
  if (savedCheck() !== null) return "check";
  if (draftSummary() !== null) return "form";
  if (waiting() !== null) return "check";
  return readJSON(IDEA_KEY) !== null || readJSON(AVATAR_PACK_KEY) !== null ? "form" : "nothing";
}

/** Takes what New Video handed over, once, and keeps it as the unfinished video before anything is written. */
export function takeCheck(): CheckDraft | null {
  const saved = savedCheck();
  if (saved) return saved;
  const sent = waiting();
  if (!sent) return null;
  for (const key of [IDEA_KEY, QUICK_KEY, AVATAR_PACK_KEY]) removeKey(key);
  const who = sent.pack.name ? `The person in the video is ${sent.pack.name}.` : "";
  const idea = [sent.idea.objective, who].filter(Boolean).join("\n\n");
  const { seconds } = sent.idea;
  return { ...EMPTY_FORM, idea, objective: sent.idea.objective, check: { ask: { idea, ...(seconds === undefined ? {} : { seconds }), pack: sent.pack, key: crypto.randomUUID(), ...(sent.idea.reference ? { reference: sent.idea.reference } : {}) }, lines: null } };
}
