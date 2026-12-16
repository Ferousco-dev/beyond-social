import { z } from "zod";

import { env } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

const idSchema = z.string().uuid();

/** Serves a project's picture to its owner; the Go API checks who owns it. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) return new Response(null, { status: 404 });
  const supabase = await createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return new Response(null, { status: 401 });

  const upstream = await fetch(`${env.NEXT_PUBLIC_API_URL.replace(/\/$/u, "")}/api/v1/editor/projects/${id}/poster`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(5_000),
  }).catch(() => null);
  if (!upstream?.ok || upstream.headers.get("Content-Type") !== "image/jpeg") return new Response(null, { status: 404 });

  return new Response(await upstream.arrayBuffer(), {
    headers: {
      "Content-Type": "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=300",
    },
  });
}
