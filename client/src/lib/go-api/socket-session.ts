import { env } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";

export interface SocketSession {
  readonly url: string;
  readonly token: string;
}

/**
 * The API's WebSocket address and the person's token, or null with no API or no
 * session. Import this file with `import()`: it brings Supabase along.
 */
export async function socketSession(): Promise<SocketSession | null> {
  const base = env.NEXT_PUBLIC_API_URL.replace(/\/$/, "");
  if (base === "") return null;
  const { data } = await createClient().auth.getSession();
  return data.session ? { url: `${base.replace(/^http/, "ws")}/ws`, token: data.session.access_token } : null;
}
