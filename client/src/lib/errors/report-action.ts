"use server";

import { z } from "zod";

import { goApi } from "@/lib/go-api/client";
import { emptyResponse } from "@/lib/go-api/admin-schemas";

const report = z.object({
  page: z.string().startsWith("/").max(300),
  message: z.string().max(1000),
  digest: z.string().max(100),
});

/**
 * Tells us a page showed its error screen. The server keeps the route, not the
 * ids in it, and emails the team at most once an hour per page. Best effort:
 * a report that cannot be sent is dropped, never shown to the person.
 */
export async function reportPageError(input: z.input<typeof report>): Promise<void> {
  const parsed = report.safeParse(input);
  if (!parsed.success) return;
  await goApi("/api/v1/page-errors", emptyResponse, { method: "POST", body: parsed.data });
}
