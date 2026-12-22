import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { goApi } from "@/lib/go-api/client";
import { emptyResponse } from "@/lib/go-api/admin-schemas";

const answer = z.object({
  platform: z.enum(["youtube", "tiktok", "instagram"]),
  code: z.string().min(1).max(2048),
  state: z.string().min(1).max(256),
});

/**
 * The platform's answer comes here after the API's callback, so the sign-in is
 * finished in a browser where its owner is signed in. The API refuses a
 * sign-in that someone else started.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const parsed = answer.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  const back = new URL("/dashboard/settings/connections", request.nextUrl.origin);
  if (!parsed.success) {
    back.searchParams.set("status", "failed");
    return noReferrer(NextResponse.redirect(back));
  }
  const { platform, code, state } = parsed.data;
  const done = await goApi(`/api/v1/social/${platform}/complete`, emptyResponse, { method: "POST", body: { code, state } });
  back.searchParams.set("platform", platform);
  back.searchParams.set("status", done.ok ? "connected" : "failed");
  return noReferrer(NextResponse.redirect(back));
}

function noReferrer(response: NextResponse): NextResponse {
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("Cache-Control", "no-store");
  return response;
}
