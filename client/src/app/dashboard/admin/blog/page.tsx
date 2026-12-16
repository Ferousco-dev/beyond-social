import { type Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { type ReactNode } from "react";

import { ExternalLink, ImageIcon, Plus } from "@/components/icons";
import { listAllPosts } from "@/features/blog/admin-actions";
import { formatPostDate } from "@/features/blog/posts";
import { env } from "@/lib/env";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Admin · Blog" };

export default async function AdminBlogPage(): Promise<ReactNode> {
  const result = await listAllPosts();
  const endpoint = `${env.NEXT_PUBLIC_API_URL.replace(/\/$/u, "")}/api/v1/callbacks/blog`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <h1 className="min-w-0 flex-1 text-2xl font-semibold tracking-tight text-ink">Blog</h1>
        <a href="/blog" target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-md">
          Open blog <ExternalLink className="size-3.5" aria-hidden />
        </a>
        <Link href="/dashboard/admin/blog/new" className="btn btn-primary btn-md">
          <Plus className="size-4" aria-hidden /> New post
        </Link>
      </div>

      {result.status !== "ok" ? (
        <p role="alert" className="text-sm text-destructive">
          {result.status === "unconfigured" ? "The service is not available right now. Try again in a few minutes." : result.message}
        </p>
      ) : result.posts.length === 0 ? (
        <div className="rounded-2xl border border-hairline bg-paper px-6 py-12 text-center">
          <p className="font-semibold text-ink">No posts yet</p>
          <p className="mt-1 text-sm text-ink-soft">Write the first one, or connect BabyLoveGrowth below.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {result.posts.map((post) => {
            const live = post.status === "published";
            return (
              <li key={post.id} className="flex items-center gap-2 rounded-2xl border border-hairline bg-paper p-2 pr-3 transition-colors hover:bg-cloud/40">
                <Link href={`/dashboard/admin/blog/${post.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="relative grid h-9 w-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-cloud text-ink-soft">
                    {post.featured_image !== "" ? <Image src={post.featured_image} alt="" fill unoptimized className="object-cover" /> : <ImageIcon className="size-5" aria-hidden />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">{post.title}</span>
                    <span className="block truncate text-xs text-ink-soft">
                      {live ? `Live since ${formatPostDate(post.published_at)}` : `Edited ${formatPostDate(post.updated_at)}`}
                      {post.category !== "" ? ` · ${post.category}` : ""}
                    </span>
                  </span>
                </Link>
                <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold", live ? "bg-success/10 text-success" : "bg-cloud text-ink-soft")}>
                  {live ? "Live" : "Draft"}
                </span>
                {live ? (
                  <a href={`/blog/${post.slug}`} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm" aria-label={`View ${post.title} on the blog`}>
                    View <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <section className="rounded-2xl border border-hairline bg-paper p-5">
        <h2 className="text-base font-semibold text-ink">Publish from BabyLoveGrowth</h2>
        <ol className="mt-3 flex list-decimal flex-col gap-2 pl-5 text-sm text-ink-soft">
          <li>In BabyLoveGrowth, open Integrations and pick Webhook.</li>
          <li>
            Use this address: <code className="break-all rounded-md bg-cloud px-1.5 py-0.5 text-[13px] text-ink">{endpoint}</code>
          </li>
          <li>
            Copy the key it gives you into <Link href="/dashboard/admin/providers" className="font-medium text-ink underline underline-offset-2">Provider keys</Link>, under Blog.
          </li>
        </ol>
        <p className="mt-3 text-sm text-ink-soft">New articles then go live here on their own.</p>
      </section>
    </div>
  );
}
