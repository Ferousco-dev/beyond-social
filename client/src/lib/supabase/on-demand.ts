import { type createClient } from "./client";

/**
 * The browser's Supabase client, fetched the first time something needs it. It
 * is about 60 kB, and only an upload or a live update ever uses it, so no page
 * carries it from the start.
 */
export async function browserSupabase(): Promise<ReturnType<typeof createClient>> {
  const { createClient: create } = await import("./client");
  return create();
}
