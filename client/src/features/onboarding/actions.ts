"use server";

import { z } from "zod";

import { INDUSTRY_MAX } from "@/features/auth/schemas";
import { goApi } from "@/lib/go-api/client";

import { FILES_AT_ONCE, setupSchema, type Setup } from "./setup";

const response = z.object({ data: setupSchema });

export type SetupResult = { readonly ok: true; readonly setup: Setup } | { readonly ok: false; readonly message: string };

async function ask(path: string, method?: "POST" | "PUT", body?: unknown): Promise<SetupResult> {
  const result = await goApi(`/api/v1/onboarding${path}`, response, { method, body });
  return result.ok ? { ok: true, setup: result.data.data } : { ok: false, message: result.message };
}

const invalid: SetupResult = { ok: false, message: "Check what you typed and try again." };

export async function getSetup(): Promise<SetupResult> {
  return ask("");
}

const personSchema = z.object({ name: z.string().max(200), phone: z.string().max(60) });

export async function savePerson(input: z.infer<typeof personSchema>): Promise<SetupResult> {
  const parsed = personSchema.safeParse(input);
  return parsed.success ? ask("/person", "PUT", parsed.data) : invalid;
}

const industrySchema = z.object({ industry: z.string().trim().min(1).max(INDUSTRY_MAX) });

export async function saveIndustry(input: z.infer<typeof industrySchema>): Promise<SetupResult> {
  const parsed = industrySchema.safeParse(input);
  return parsed.success ? ask("/industry", "PUT", parsed.data) : invalid;
}

const homeSchema = z.object({ name: z.string().max(200), about: z.string().max(2000) });

export async function saveHome(input: z.infer<typeof homeSchema>): Promise<SetupResult> {
  const parsed = homeSchema.safeParse(input);
  return parsed.success ? ask("/home", "PUT", parsed.data) : invalid;
}

const fileSchema = z.object({ slot: z.enum(["face", "voice"]), mediaId: z.string().uuid(), permission: z.boolean() });

export async function addFile(input: z.infer<typeof fileSchema>): Promise<SetupResult> {
  const parsed = fileSchema.safeParse(input);
  if (!parsed.success) return invalid;
  return ask("/files", "POST", { slot: parsed.data.slot, media_id: parsed.data.mediaId, permission: parsed.data.permission });
}

const homeFilesSchema = z.object({ kind: z.enum(["photo", "video"]), mediaIds: z.array(z.string().uuid()).min(1).max(FILES_AT_ONCE) });

export async function addHomeFiles(input: z.infer<typeof homeFilesSchema>): Promise<SetupResult> {
  const parsed = homeFilesSchema.safeParse(input);
  return parsed.success ? ask("/home/files", "POST", { kind: parsed.data.kind, media_ids: parsed.data.mediaIds }) : invalid;
}

const nameSchema = z.object({ id: z.string().uuid(), name: z.string().trim().min(1).max(200) });

export async function nameFile(input: z.infer<typeof nameSchema>): Promise<SetupResult> {
  const parsed = nameSchema.safeParse(input);
  return parsed.success ? ask(`/files/${parsed.data.id}/name`, "PUT", { name: parsed.data.name }) : invalid;
}

export async function finishSetup(): Promise<SetupResult> {
  return ask("/finish", "POST");
}
