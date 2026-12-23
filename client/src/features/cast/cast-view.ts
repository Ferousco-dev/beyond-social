import type { CastMember } from "./types.ts";

const MAX_NAME = 40;

/** The picture a cast member is shown by: their close-up, or the scene when there is none. */
export function castPicture(member: Pick<CastMember, "portrait_url" | "scene_url">): string {
  return member.portrait_url !== "" ? member.portrait_url : member.scene_url;
}

/** What a cast member is called on screen. One the server could not name is "Unnamed". */
export function castTitle(member: Pick<CastMember, "name">): string {
  const name = member.name.trim();
  return name === "" ? "Unnamed" : name;
}

/** The name to save after an edit, or null when nothing should be sent. */
export function nameToSave(draft: string, current: string): string | null {
  const name = draft.trim();
  if (name === "" || name === current.trim() || [...name].length > MAX_NAME) return null;
  return name;
}

/** A save that throws (the network dropped, the server is down) is answered as the service being down. */
export async function orDown<T>(work: Promise<T>): Promise<T | { readonly status: "unconfigured" }> {
  try {
    return await work;
  } catch {
    return { status: "unconfigured" };
  }
}
