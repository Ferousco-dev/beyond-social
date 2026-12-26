import { z } from "zod";

export { givenName } from "../asset-library/labels.ts";

export const MIN_PHOTOS = 3;
export const MAX_FILES = { photo: 20, video: 5 } as const;
/** How many files the server takes in one request. */
export const FILES_AT_ONCE = 4;

export type HomeKind = keyof typeof MAX_FILES;

const fileSchema = z.object({ id: z.string(), label: z.string(), url: z.string() });

export const setupSchema = z.object({
  done: z.boolean(),
  missing: z.array(z.string()),
  name: z.string(),
  phone: z.string(),
  face: fileSchema.nullable(),
  voice: fileSchema.nullable(),
  home_name: z.string(),
  about: z.string(),
  photos: z.array(fileSchema),
  videos: z.array(fileSchema),
});

export type Setup = z.infer<typeof setupSchema>;
export type HomeFile = z.infer<typeof fileSchema>;


export type Screen = "you" | "property" | "ready";

const ABOUT_YOU = ["name", "phone", "face", "voice"];

/** The screen to open on: the first one with something missing, so coming back never starts over. */
export function screenFor(setup: Pick<Setup, "done" | "missing">): Screen {
  if (setup.done) return "ready";
  return setup.missing.some((part) => ABOUT_YOU.includes(part)) ? "you" : "property";
}

export function groupsOf<T>(items: readonly T[], size: number): T[][] {
  const groups: T[][] = [];
  for (let at = 0; at < items.length; at += size) groups.push(items.slice(at, at + size));
  return groups;
}

/** What is still needed on the property screen, in the order it is asked, or null when nothing is. */
export function propertyProblem(input: { readonly name: string; readonly photos: number; readonly unnamed?: HomeKind | null; readonly about: string }): { readonly field: "name" | HomeKind | "about"; readonly message: string } | null {
  if (input.name.trim() === "") return { field: "name", message: "Give the property a name." };
  if (input.photos < MIN_PHOTOS) {
    const more = MIN_PHOTOS - input.photos;
    return { field: "photo", message: `Add ${more} more ${more === 1 ? "photo" : "photos"}.` };
  }
  if (input.unnamed) return { field: input.unnamed, message: `Name each ${input.unnamed}.` };
  if (input.about.trim() === "") return { field: "about", message: "Write at least one note about it." };
  return null;
}

const ADMIN_PAGES = "/dashboard/admin";

/** Whether this page waits for setup. Only the admin pages open without it. */
export function needsSetupFirst(path: string): boolean {
  return path !== ADMIN_PAGES && !path.startsWith(`${ADMIN_PAGES}/`);
}
