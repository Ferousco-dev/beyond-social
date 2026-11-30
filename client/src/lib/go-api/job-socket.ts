import { env } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";

import { toJobView, type JobView } from "./jobs";
import { jobSchema } from "./schemas";

const RECONNECT_MIN_MS = 1_000;
const RECONNECT_MAX_MS = 15_000;

export interface JobSocketHandlers {
  onUpdate: (job: JobView) => void;
  onResync: () => void;
  onConnection: (connected: boolean) => void;
}

/**
 * Live updates for one job over the Go API's WebSocket, until the returned
 * stop is called.
 *
 * The socket authenticates by sending the access token as its first message,
 * so the token never appears in a URL. After any reconnect `onResync` fires so
 * the caller can fetch the job over HTTP and recover whatever it missed while
 * disconnected. Handlers are read when an event arrives, so they may be
 * swapped on the object while it runs. Does nothing when no API is set.
 */
export function watchJob(jobId: string, handlers: Readonly<JobSocketHandlers>): () => void {
  const url = socketUrl();
  if (url === "") return () => undefined;
  let socket: WebSocket | null = null;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let delay = RECONNECT_MIN_MS;
  let disposed = false;

  const connect = async () => {
    const { data } = await createClient().auth.getSession();
    if (disposed || !data.session) return;

    socket = new WebSocket(url);
    socket.onopen = () => {
      socket?.send(JSON.stringify({ type: "auth", token: data.session?.access_token }));
    };
    socket.onmessage = (message: MessageEvent<string>) => {
      const event = parseEvent(message.data);
      if (event === null) return;
      if (event.type === "connection.ready") {
        delay = RECONNECT_MIN_MS;
        handlers.onConnection(true);
        handlers.onResync();
      } else if (event.type.startsWith("job.") && event.resourceId === jobId && event.job) {
        handlers.onUpdate(event.job);
      }
    };
    socket.onclose = () => {
      handlers.onConnection(false);
      if (disposed) return;
      retry = setTimeout(() => void connect(), delay);
      delay = Math.min(delay * 2, RECONNECT_MAX_MS);
    };
  };

  void connect();
  return () => {
    disposed = true;
    clearTimeout(retry);
    handlers.onConnection(false);
    socket?.close();
  };
}

function parseEvent(raw: string): { type: string; resourceId: string; job: JobView | null } | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const { type, resource_id: resourceId, payload } = value as Record<string, unknown>;
    if (typeof type !== "string" || typeof resourceId !== "string") return null;
    const job = jobSchema.safeParse(payload);
    return { type, resourceId, job: job.success ? toJobView(job.data) : null };
  } catch {
    return null;
  }
}

/** The API's WebSocket endpoint, derived from its base URL. */
function socketUrl(): string {
  const base = env.NEXT_PUBLIC_API_URL.replace(/\/$/, "");
  return base === "" ? "" : `${base.replace(/^http/, "ws")}/ws`;
}
