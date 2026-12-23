"use server";

import { z } from "zod";

import { goApi, isGoApiConfigured } from "@/lib/go-api/client";

import { MAX_CAST_NAME, castMemberSchema, type CastMember } from "./types";

type Failure = { readonly status: "unconfigured" } | { readonly status: "error"; readonly message: string };

const listResponse = z.object({ data: z.array(castMemberSchema) });
const oneResponse = z.object({ data: castMemberSchema.partial({ scene_url: true, portrait_url: true }) });
const idSchema = z.string().uuid();
const nameSchema = z.string().trim().min(1, "Give them a name").max(MAX_CAST_NAME, `Names run up to ${MAX_CAST_NAME} characters`);

/** The saved cast. A server without a cast yet, or one that is down, answers with none. */
export async function listCast(): Promise<readonly CastMember[]> {
  if (!isGoApiConfigured()) return [];
  const result = await goApi("/api/v1/cast", listResponse);
  return result.ok ? result.data.data : [];
}

export async function renameCastMember(id: string, name: string): Promise<{ readonly status: "ok"; readonly name: string } | Failure> {
  const parsed = z.object({ id: idSchema, name: nameSchema }).safeParse({ id, name });
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Check the name." };
  if (!isGoApiConfigured()) return { status: "unconfigured" };
  const result = await goApi(`/api/v1/cast/${parsed.data.id}`, oneResponse, { method: "PATCH", body: { name: parsed.data.name } });
  return result.ok ? { status: "ok", name: result.data.data.name } : { status: "error", message: result.message };
}

export async function removeCastMember(id: string): Promise<{ readonly status: "ok" } | Failure> {
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { status: "error", message: "We could not find them. Refresh the page and try again." };
  if (!isGoApiConfigured()) return { status: "unconfigured" };
  const result = await goApi(`/api/v1/cast/${parsed.data}`, z.null(), { method: "DELETE" });
  return result.ok ? { status: "ok" } : { status: "error", message: result.message };
}
