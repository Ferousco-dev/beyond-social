import { type Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode } from "react";

import { getAnyPost } from "@/features/blog/admin-actions";
import { ArticleView } from "@/features/blog/components/article-view";

export const metadata: Metadata = { title: "Preview", robots: { index: false, follow: false } };

/** A post exactly as it will look on the blog, draft or not. Only admins can open it. */
export default async function BlogPreviewPage({ params }: { params: Promise<{ id: string }> }): Promise<ReactNode> {
  const { id } = await params;
  const result = await getAnyPost(id);
  if (result.status !== "ok") notFound();
  const { post } = result;

  return (
    <ArticleView
      post={post}
      banner={
        <p className="mb-6 inline-flex items-center gap-3 rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-[#0a1a38]">
          {post.status === "published" ? "Preview of a live post" : "Draft preview: only admins can see this"}
          <Link href={`/dashboard/admin/blog/${post.id}`} className="text-[var(--brand)] underline underline-offset-2">Edit</Link>
        </p>
      }
    />
  );
}
