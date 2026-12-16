import { type Metadata } from "next";
import { notFound } from "next/navigation";
import { type ReactNode } from "react";

import { getAnyPost } from "@/features/blog/admin-actions";
import { BlogForm } from "@/features/blog/components/blog-form";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Admin · Edit post" };

export default async function AdminBlogEditPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}): Promise<ReactNode> {
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const result = await getAnyPost(id);
  if (result.status !== "ok") notFound();
  const justSaved = saved === "published" || saved === "draft" ? saved : null;

  return <BlogForm key={result.post.id} post={result.post} justSaved={justSaved} siteUrl={env.NEXT_PUBLIC_APP_URL} />;
}
