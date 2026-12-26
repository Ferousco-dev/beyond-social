import type { Route } from "next";
import { z } from "zod";

/** The upload a clip was refused for, and where to go back to once it is changed. */
export const fixSchema = z.object({
  fix: z.enum(["voice", "face", "place"]),
  media: z.string().uuid(),
  /** A photo of the place in the same video, which tells the asset apart when a shared face or voice is in several. */
  near: z.string().uuid().optional(),
  project: z.string().uuid(),
});
export type Fix = z.infer<typeof fixSchema>;
export type FixKind = Fix["fix"];

export const FIX_NAME: Readonly<Record<FixKind, string>> = { voice: "voice", face: "face photo", place: "room photo" };

/** Opens Assets at the file to change. */
export function fixHref(fix: Fix): Route {
  const { near, ...rest } = fix;
  return `/dashboard/assets?${new URLSearchParams({ ...rest, ...(near ? { near } : {}) }).toString()}` as Route;
}

interface Filed {
  readonly media_id: string;
}

/** The asset to open: the one holding the file and the place of the video, else the nearest match. */
export function fixCard<C extends { readonly items: readonly Filed[] }>(cards: readonly C[], fix: Fix): C | null {
  const holds = (card: C, id: string | undefined): boolean => id !== undefined && card.items.some((file) => file.media_id === id);
  return cards.find((card) => holds(card, fix.media) && holds(card, fix.near)) ?? cards.find((card) => holds(card, fix.near)) ?? cards.find((card) => holds(card, fix.media)) ?? null;
}

export type Swaps = Readonly<Record<string, string>>;

const keyFor = (project: string): string => `bs-swaps-${project}`;

/** The files replaced for one video in this tab: the refused one, and the one to use instead. */
export function readSwaps(project: string): Swaps {
  try {
    const parsed = z.record(z.string().uuid(), z.string().uuid()).safeParse(JSON.parse(window.sessionStorage.getItem(keyFor(project)) ?? "{}"));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

export function rememberSwap(project: string, refused: string, instead: string): void {
  try {
    window.sessionStorage.setItem(keyFor(project), JSON.stringify({ ...readSwaps(project), [refused]: instead }));
  } catch {
    return;
  }
}
