"use server";

import { z } from "zod";

import { goApi, isGoApiConfigured } from "@/lib/go-api/client";

import { ASSET_KINDS, MAX_GROUP_NAME, MAX_GROUP_NOTES, libraryAssetSchema, libraryGroupSchema, type LibraryAsset, type LibraryGroup } from "./types";

type Failure = { readonly status: "unconfigured" } | { readonly status: "error"; readonly message: string };
export type AssetResult = { readonly status: "ok"; readonly asset: LibraryAsset } | Failure;

const listResponse = z.object({ data: z.array(libraryAssetSchema) });
const oneResponse = z.object({ data: libraryAssetSchema });
const idSchema = z.string().uuid();
const labelSchema = z.string().trim().min(1, "Give it a label").max(60, "Labels run up to 60 characters");

const unconfigured = { status: "unconfigured" } as const;

export async function listLibraryAssets(): Promise<{ readonly status: "ok"; readonly assets: readonly LibraryAsset[] } | Failure> {
  if (!isGoApiConfigured()) return unconfigured;
  const result = await goApi("/api/v1/assets", listResponse);
  return result.ok ? { status: "ok", assets: result.data.data } : { status: "error", message: result.message };
}

export interface SavedLibrary {
  readonly list: Awaited<ReturnType<typeof listLibraryAssets>>;
  readonly groups: readonly LibraryGroup[];
  readonly readAt: number;
}

/** Everything saved, read while a page is being made so it arrives with it. */
export async function readLibrary(): Promise<SavedLibrary> {
  const [list, groups] = await Promise.all([listLibraryAssets(), listLibraryGroups()]);
  return { list, groups, readAt: Date.now() };
}

const createSchema = z.object({ kind: z.enum(ASSET_KINDS), label: labelSchema, mediaId: idSchema, groupId: idSchema.optional() });

export async function createLibraryAsset(input: z.input<typeof createSchema>): Promise<AssetResult> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Check the details and try again." };
  if (!isGoApiConfigured()) return unconfigured;
  const { kind, label, mediaId, groupId } = parsed.data;
  const result = await goApi("/api/v1/assets", oneResponse, { method: "POST", body: { kind, label, media_id: mediaId } });
  if (!result.ok) return { status: "error", message: result.message };
  // Filed after it is saved: a failed filing keeps the asset, just ungrouped.
  if (groupId) {
    const filed = await assignLibraryGroup(result.data.data.id, groupId);
    if (filed.status === "ok") return filed;
  }
  return { status: "ok", asset: result.data.data };
}

export async function relabelLibraryAsset(id: string, label: string): Promise<AssetResult> {
  const parsed = z.object({ id: idSchema, label: labelSchema }).safeParse({ id, label });
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Check the label." };
  if (!isGoApiConfigured()) return unconfigured;
  const result = await goApi(`/api/v1/assets/${parsed.data.id}`, oneResponse, { method: "PATCH", body: { label: parsed.data.label } });
  return result.ok ? { status: "ok", asset: result.data.data } : { status: "error", message: result.message };
}

export async function consentLibraryAsset(id: string): Promise<AssetResult> {
  if (!idSchema.safeParse(id).success) return { status: "error", message: "That asset could not be found." };
  if (!isGoApiConfigured()) return unconfigured;
  const result = await goApi(`/api/v1/assets/${id}/consent`, oneResponse, { method: "POST" });
  return result.ok ? { status: "ok", asset: result.data.data } : { status: "error", message: result.message };
}

export async function deleteLibraryAsset(id: string): Promise<{ readonly status: "ok" } | Failure> {
  if (!idSchema.safeParse(id).success) return { status: "error", message: "That asset could not be found." };
  if (!isGoApiConfigured()) return unconfigured;
  const result = await goApi(`/api/v1/assets/${id}`, z.null(), { method: "DELETE" });
  return result.ok ? { status: "ok" } : { status: "error", message: result.message };
}

export type GroupResult = { readonly status: "ok"; readonly group: LibraryGroup } | Failure;

const groupList = z.object({ data: z.array(libraryGroupSchema) });
const groupOne = z.object({ data: libraryGroupSchema });
const nameSchema = z.string().trim().min(1, "Give the group a name").max(MAX_GROUP_NAME, `Group names run up to ${MAX_GROUP_NAME} characters`);

/** The person's groups. A server without groups yet answers with none. */
export async function listLibraryGroups(): Promise<readonly LibraryGroup[]> {
  if (!isGoApiConfigured()) return [];
  const result = await goApi("/api/v1/assets/groups", groupList);
  return result.ok ? result.data.data : [];
}

export async function createLibraryGroup(name: string): Promise<GroupResult> {
  const parsed = nameSchema.safeParse(name);
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Check the name." };
  if (!isGoApiConfigured()) return unconfigured;
  const result = await goApi("/api/v1/assets/groups", groupOne, { method: "POST", body: { name: parsed.data } });
  return result.ok ? { status: "ok", group: result.data.data } : { status: "error", message: result.message };
}

export async function renameLibraryGroup(id: string, name: string): Promise<GroupResult> {
  const parsed = z.object({ id: idSchema, name: nameSchema }).safeParse({ id, name });
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Check the name." };
  if (!isGoApiConfigured()) return unconfigured;
  const result = await goApi(`/api/v1/assets/groups/${parsed.data.id}`, groupOne, { method: "PATCH", body: { name: parsed.data.name } });
  return result.ok ? { status: "ok", group: result.data.data } : { status: "error", message: result.message };
}

export async function noteLibraryGroup(id: string, about: string): Promise<GroupResult> {
  const parsed = z.object({ id: idSchema, about: z.string().trim().max(MAX_GROUP_NOTES, `Notes run up to ${MAX_GROUP_NOTES} characters`) }).safeParse({ id, about });
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Check the notes." };
  if (!isGoApiConfigured()) return unconfigured;
  const result = await goApi(`/api/v1/assets/groups/${parsed.data.id}/notes`, groupOne, { method: "PUT", body: { about: parsed.data.about } });
  return result.ok ? { status: "ok", group: result.data.data } : { status: "error", message: result.message };
}

/** Puts the voice saved at setup on one asset, or takes it off that asset only. */
export async function shareLibraryVoice(id: string, shared: boolean): Promise<GroupResult> {
  const parsed = z.object({ id: idSchema, shared: z.boolean() }).safeParse({ id, shared });
  if (!parsed.success) return { status: "error", message: "That asset could not be found." };
  if (!isGoApiConfigured()) return unconfigured;
  const result = await goApi(`/api/v1/assets/groups/${parsed.data.id}/voice`, groupOne, { method: "PUT", body: { shared: parsed.data.shared } });
  return result.ok ? { status: "ok", group: result.data.data } : { status: "error", message: result.message };
}

const referenceInput = z.object({ id: idSchema, url: z.string().url().max(2000), key: z.string().min(8).max(128), mediaId: idSchema.optional() });

/** Saves a video for an asset to follow. Every group comes back: the first one saved is shared by all of them. */
export async function saveLibraryReference(input: z.input<typeof referenceInput>): Promise<{ readonly status: "ok"; readonly groups: readonly LibraryGroup[] } | Failure> {
  const parsed = referenceInput.safeParse(input);
  if (!parsed.success) return { status: "error", message: "That video could not be saved. Add it again." };
  if (!isGoApiConfigured()) return unconfigured;
  const { id, url, key, mediaId } = parsed.data;
  const result = await goApi(`/api/v1/assets/groups/${id}/reference`, groupList, { method: "PUT", body: { url, key, ...(mediaId ? { media_id: mediaId } : {}) } });
  return result.ok ? { status: "ok", groups: result.data.data } : { status: "error", message: result.message };
}

/** Removes the reference saved on this group itself. */
export async function removeLibraryReference(id: string): Promise<GroupResult> {
  if (!idSchema.safeParse(id).success) return { status: "error", message: "That asset could not be found." };
  if (!isGoApiConfigured()) return unconfigured;
  const result = await goApi(`/api/v1/assets/groups/${id}/reference`, groupOne, { method: "DELETE" });
  return result.ok ? { status: "ok", group: result.data.data } : { status: "error", message: result.message };
}

/** Puts the shared reference on one asset, or takes it off that asset only. */
export async function shareLibraryReference(id: string, shared: boolean): Promise<GroupResult> {
  const parsed = z.object({ id: idSchema, shared: z.boolean() }).safeParse({ id, shared });
  if (!parsed.success) return { status: "error", message: "That asset could not be found." };
  if (!isGoApiConfigured()) return unconfigured;
  const result = await goApi(`/api/v1/assets/groups/${parsed.data.id}/reference/shared`, groupOne, { method: "PUT", body: { shared: parsed.data.shared } });
  return result.ok ? { status: "ok", group: result.data.data } : { status: "error", message: result.message };
}

/** Deletes the group only; its assets stay in the library. */
export async function deleteLibraryGroup(id: string): Promise<{ readonly status: "ok" } | Failure> {
  if (!idSchema.safeParse(id).success) return { status: "error", message: "That group could not be found." };
  if (!isGoApiConfigured()) return unconfigured;
  const result = await goApi(`/api/v1/assets/groups/${id}`, z.null(), { method: "DELETE" });
  return result.ok ? { status: "ok" } : { status: "error", message: result.message };
}

/** Files an asset in a group, or takes it out of any when groupId is empty. */
export async function assignLibraryGroup(assetId: string, groupId: string): Promise<AssetResult> {
  const parsed = z.object({ assetId: idSchema, groupId: z.union([idSchema, z.literal("")]) }).safeParse({ assetId, groupId });
  if (!parsed.success) return { status: "error", message: "That asset or group could not be found." };
  if (!isGoApiConfigured()) return unconfigured;
  const result = await goApi(`/api/v1/assets/${parsed.data.assetId}/group`, oneResponse, { method: "PUT", body: { group_id: parsed.data.groupId } });
  return result.ok ? { status: "ok", asset: result.data.data } : { status: "error", message: result.message };
}
