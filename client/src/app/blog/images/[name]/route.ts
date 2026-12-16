import { NextResponse } from "next/server";

import { env } from "@/lib/env";
import { safeImageSrc, BLOG_IMAGE_PATH } from "@/features/blog/markdown";

/**
 * A blog picture at a lasting address on this site. The API answers with a
 * short-lived storage link, which the visitor is sent on to; the address in a
 * post never changes even when the API moves.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }): Promise<Response> {
  const { name } = await params;
  const api = env.NEXT_PUBLIC_API_URL.replace(/\/$/u, "");
  if (api === "" || !safeImageSrc(BLOG_IMAGE_PATH + name)) return new NextResponse(null, { status: 404 });
  try {
    const response = await fetch(`${api}/api/v1/blog/images/${name}`, { redirect: "manual", next: { revalidate: 3000 } });
    const location = response.headers.get("location");
    if (response.status !== 302 || !location?.startsWith("https://")) return new NextResponse(null, { status: 404 });
    return NextResponse.redirect(location, { status: 302, headers: { "Cache-Control": "public, max-age=3000" } });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
