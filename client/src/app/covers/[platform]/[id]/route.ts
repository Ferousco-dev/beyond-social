import { NextResponse } from "next/server";

import { env } from "@/lib/env";
import { isCoverAddress } from "@/features/discover/lib/covers";

/**
 * A search cover at a lasting address on this site. The API answers with a
 * short-lived storage link, which the visitor is sent on to.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ platform: string; id: string }> }): Promise<Response> {
  const { platform, id } = await params;
  const api = env.NEXT_PUBLIC_API_URL.replace(/\/$/u, "");
  if (api === "" || !isCoverAddress(platform, id)) return new NextResponse(null, { status: 404 });
  try {
    const response = await fetch(`${api}/api/v1/covers/${platform}/${id}`, { redirect: "manual", next: { revalidate: 3000 } });
    const location = response.headers.get("location");
    if (response.status !== 302 || !location?.startsWith("https://")) return new NextResponse(null, { status: 404 });
    return NextResponse.redirect(location, { status: 302, headers: { "Cache-Control": "public, max-age=3000" } });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
