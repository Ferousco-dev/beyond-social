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


/** Whether the account still needs its name or phone. A face, a voice and a property wait until a video is made. */
export function needsAccount(missing: readonly string[]): boolean {
  return missing.includes("name") || missing.includes("phone");
}

export type VideoNeed = "you" | "property";

/** What to ask for before a video, in order. Someone who already picked photos is not asked for a property. */
export function videoNeeds(setup: Pick<Setup, "face" | "voice" | "photos" | "videos">, hasPlaces: boolean): VideoNeed[] {
  const person = setup.face === null || setup.voice === null;
  const property = !hasPlaces && setup.photos.length + setup.videos.length === 0;
  return [...(person ? (["you"] as const) : []), ...(property ? (["property"] as const) : [])];
}

export function groupsOf<T>(items: readonly T[], size: number): T[][] {
  const groups: T[][] = [];
  for (let at = 0; at < items.length; at += size) groups.push(items.slice(at, at + size));
  return groups;
}

/** What is still needed on the property screen, in the order it is asked, or null when nothing is. */
export function propertyProblem(input: { /** What it is called in their business. */ readonly one?: string; readonly name: string; readonly photos: number; readonly unnamed?: HomeKind | null; readonly about: string }): { readonly field: "name" | HomeKind | "about"; readonly message: string } | null {
  if (input.name.trim() === "") return { field: "name", message: `Give the ${input.one ?? "property"} a name.` };
  if (input.photos < MIN_PHOTOS) {
    const more = MIN_PHOTOS - input.photos;
    return { field: "photo", message: `Add ${more} more ${more === 1 ? "photo" : "photos"}.` };
  }
  if (input.unnamed) return { field: input.unnamed, message: `Name each ${input.unnamed}.` };
  if (input.about.trim() === "") return { field: "about", message: "Write at least one note about it." };
  return null;
}

const ADMIN_PAGES = "/dashboard/admin";

/** Whether this page waits for the account to have a name and phone. Only the admin pages open without it. */
export function needsSetupFirst(path: string): boolean {
  return path !== ADMIN_PAGES && !path.startsWith(`${ADMIN_PAGES}/`);
}
