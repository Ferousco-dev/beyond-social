import { NextResponse, type NextRequest } from "next/server";

import { isParallelCall, PARALLEL_CALLS } from "@/lib/parallel-calls/registry";
import { sameOrigin } from "@/lib/parallel-calls/same-origin";

/** Larger than any project save the editor sends, smaller than anything abusive. */
const MAX_BODY_BYTES = 2_000_000;

const refused = (status: number): NextResponse => NextResponse.json({ error: "refused" }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!sameOrigin(request.headers.get("origin"), request.headers.get("host"))) return refused(403);
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return refused(413);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return refused(400);
  }
  if (typeof body !== "object" || body === null) return refused(400);
  const { name, args } = body as { name?: unknown; args?: unknown };
  if (!isParallelCall(name) || !Array.isArray(args) || args.length > 4) return refused(404);
  try {
    const call = PARALLEL_CALLS[name] as (...input: unknown[]) => Promise<unknown>;
    const result = await call(...args);
    return NextResponse.json({ result: result ?? null }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return refused(500);
  }
}
