"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { goApi, isGoApiConfigured } from "@/lib/go-api/client";
import { blogListResponse, blogResponse } from "@/lib/go-api/schemas";
import type { GoBlogPost } from "@/lib/go-api/schemas";

import { BLOG_CACHE_TAG } from "./queries";

export type BlogAdminResult =
  | { readonly status: "ok"; readonly post: GoBlogPost }
  | { readonly status: "unconfigured" }
  | { readonly status: "error"; readonly message: string };

const postSchema = z.object({
  slug: z.string().trim().toLowerCase().min(1).max(120),
  title: z.string().trim().min(1).max(200),
  excerpt: z.string().trim().max(500),
  content: z.string(),
  featured_image: z.string().trim().max(2000),
  category: z.string().trim().max(80),
  tags: z.array(z.string().trim().min(1).max(40)).max(12),
  seo_title: z.string().trim().max(200),
  seo_description: z.string().trim().max(500),
  status: z.enum(["draft", "published"]),
});

/** Shows a saved change on the blog at once instead of after the next refresh. */
function refreshBlog(): void {
  revalidateTag(BLOG_CACHE_TAG);
  revalidatePath("/blog", "layout");
  revalidatePath("/sitemap.xml");
}

const pictureSlot = z.object({ data: z.object({ bucket: z.string(), path: z.string(), token: z.string(), src: z.string() }) });

/** A one-time pass to upload one picture for a post, straight to storage. */
export async function blogPictureSlot(contentType: string, size: number): Promise<
  | { readonly status: "ok"; readonly bucket: string; readonly path: string; readonly token: string; readonly src: string }
  | { readonly status: "error"; readonly message: string }
> {
  if (!isGoApiConfigured()) return { status: "error", message: "The service is not available right now. Try again in a few minutes." };
  const result = await goApi("/api/v1/admin/blog/images", pictureSlot, { method: "POST", body: { content_type: contentType, size } });
  return result.ok ? { status: "ok", ...result.data.data } : { status: "error", message: result.message };
}

function bodyOf(data: z.infer<typeof postSchema>): Record<string, unknown> {
  return { ...data };
}

export async function listAllPosts(): Promise<
  | { readonly status: "ok"; readonly posts: readonly GoBlogPost[] }
  | { readonly status: "unconfigured" }
  | { readonly status: "error"; readonly message: string }
> {
  if (!isGoApiConfigured()) return { status: "unconfigured" };
  const result = await goApi("/api/v1/admin/blog?limit=100", blogListResponse);
  return result.ok
    ? { status: "ok", posts: result.data.data }
    : { status: "error", message: result.message };
}

export async function getAnyPost(id: string): Promise<BlogAdminResult> {
  if (!z.string().uuid().safeParse(id).success) return { status: "error", message: "That post could not be found." };
  if (!isGoApiConfigured()) return { status: "unconfigured" };
  const result = await goApi(`/api/v1/admin/blog/${id}`, blogResponse);
  return result.ok ? { status: "ok", post: result.data.data } : { status: "error", message: result.message };
}

export async function createPost(input: z.input<typeof postSchema>): Promise<BlogAdminResult> {
  const parsed = postSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: "Check the fields and try again." };
  if (!isGoApiConfigured()) return { status: "unconfigured" };
  const result = await goApi("/api/v1/admin/blog", blogResponse, { method: "POST", body: bodyOf(parsed.data) });
  if (!result.ok) return { status: "error", message: result.message };
  refreshBlog();
  return { status: "ok", post: result.data.data };
}

export async function updatePost(id: string, input: z.input<typeof postSchema>): Promise<BlogAdminResult> {
  if (!z.string().uuid().safeParse(id).success) return { status: "error", message: "That post could not be found." };
  const parsed = postSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: "Check the fields and try again." };
  if (!isGoApiConfigured()) return { status: "unconfigured" };
  const result = await goApi(`/api/v1/admin/blog/${id}`, blogResponse, { method: "PUT", body: bodyOf(parsed.data) });
  if (!result.ok) return { status: "error", message: result.message };
  refreshBlog();
  return { status: "ok", post: result.data.data };
}

export async function deletePost(id: string): Promise<{ readonly status: "ok" } | { readonly status: "error"; readonly message: string }> {
  if (!z.string().uuid().safeParse(id).success) return { status: "error", message: "That post could not be found." };
  if (!isGoApiConfigured()) return { status: "error", message: "The service is not available right now. Try again in a few minutes." };
  const result = await goApi(`/api/v1/admin/blog/${id}`, z.null(), { method: "DELETE" });
  if (!result.ok) return { status: "error", message: result.message };
  refreshBlog();
  return { status: "ok" };
}
