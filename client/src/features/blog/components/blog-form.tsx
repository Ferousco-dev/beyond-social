"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { ArrowLeft, CheckCircle2, ExternalLink, Eye } from "@/components/icons";
import { useConfirm } from "@/components/ui/use-confirm";
import type { GoBlogPost } from "@/lib/go-api/schemas";
import { cn } from "@/lib/utils";

import { createPost, deletePost, updatePost } from "../admin-actions";
import { slugFromTitle } from "../posts";
import { CoverPicker } from "./cover-picker";
import { PostBodyEditor } from "./post-body-editor";

const field =
  "h-11 w-full rounded-xl border border-hairline bg-paper px-3 text-sm text-ink placeholder:text-ink-soft focus:outline-none focus:border-ink/30 focus:ring-4 focus:ring-ink/5";
const label = "mb-1.5 block text-[13px] font-semibold text-ink";

type Status = "draft" | "published";
type Saved = Status | null;

type Fields = {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  featured_image: string;
  category: string;
  tags: string;
  seo_title: string;
  seo_description: string;
};

function fieldsOf(post?: GoBlogPost): Fields {
  return {
    title: post?.title ?? "",
    slug: post?.slug ?? "",
    excerpt: post?.excerpt ?? "",
    content: post?.content ?? "",
    featured_image: post?.featured_image ?? "",
    category: post?.category ?? "",
    tags: post?.tags.join(", ") ?? "",
    seo_title: post?.seo_title ?? "",
    seo_description: post?.seo_description ?? "",
  };
}

function Counter({ value, best }: { readonly value: string; readonly best: number }): ReactNode {
  return <span className={cn("text-xs tabular-nums", value.length > best ? "text-destructive" : "text-ink-soft")}>{value.length}/{best}</span>;
}

/** Writes and edits one post. Saving keeps you here, with a link to see the post as readers will. */
export function BlogForm({ post, justSaved = null, siteUrl }: { readonly post?: GoBlogPost; readonly justSaved?: Saved; readonly siteUrl: string }): ReactNode {
  const { confirm, dialog } = useConfirm();
  const router = useRouter();
  const [fields, setFields] = useState<Fields>(() => fieldsOf(post));
  const [slugTouched, setSlugTouched] = useState(Boolean(post));
  const [status, setStatus] = useState<Status>(post?.status ?? "draft");
  const [saved, setSaved] = useState<Saved>(justSaved);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const live = status === "published";
  const host = siteUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");

  function set<K extends keyof Fields>(key: K, value: Fields[K]): void {
    setSaved(null);
    setFields((current) => {
      const next = { ...current, [key]: value };
      if (key === "title" && !slugTouched) next.slug = slugFromTitle(String(value));
      return next;
    });
  }

  async function save(next: Status): Promise<void> {
    setError(null);
    if (fields.title.trim() === "") return setError("Give the post a title first.");
    if (fields.slug === "") return setError("Give the post a web address.");
    setBusy(true);
    const input = {
      ...fields,
      slug: slugFromTitle(fields.slug),
      tags: fields.tags.split(",").map((tag) => tag.trim()).filter((tag) => tag !== ""),
      status: next,
    };
    const result = post ? await updatePost(post.id, input) : await createPost(input);
    setBusy(false);
    if (result.status !== "ok") {
      setError(result.status === "unconfigured" ? "The service is not available right now. Try again in a few minutes." : result.message);
      return;
    }
    if (!post) {
      router.replace(`/dashboard/admin/blog/${result.post.id}?saved=${next}`);
      return;
    }
    setStatus(result.post.status);
    setSaved(result.post.status);
    router.refresh();
  }

  async function onDelete(): Promise<void> {
    if (!post) return;
    const ok = await confirm({
      title: `Delete “${post.title}”?`,
      description: "The post is taken off the blog. This cannot be undone.",
      confirmLabel: "Delete post",
      tone: "destructive",
    });
    if (!ok) return;
    setBusy(true);
    const result = await deletePost(post.id);
    if (result.status !== "ok") {
      setBusy(false);
      setError(result.message);
      return;
    }
    router.push("/dashboard/admin/blog");
    router.refresh();
  }

  const searchTitle = fields.seo_title || fields.title || "Post title";
  const searchText = fields.seo_description || fields.excerpt || "A short summary of the post shows here in search results.";

  return (
    <form onSubmit={(event) => { event.preventDefault(); void save("published"); }} noValidate className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/dashboard/admin/blog" className="btn btn-ghost btn-sm" aria-label="All posts">
          <ArrowLeft className="size-4" aria-hidden /> Posts
        </Link>
        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", live ? "bg-success/10 text-success" : "bg-cloud text-ink-soft")}>
          {live ? "Live" : "Draft"}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {post ? (
            <a href={`/blog/preview/${post.id}`} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-md">
              <Eye className="size-4" aria-hidden /> Preview
            </a>
          ) : null}
          {live ? (
            <button type="button" disabled={busy} onClick={() => void save("draft")} className="btn btn-secondary btn-md">Unpublish</button>
          ) : (
            <button type="button" disabled={busy} onClick={() => void save("draft")} className="btn btn-secondary btn-md">Save draft</button>
          )}
          <button type="submit" disabled={busy} className="btn btn-primary btn-md">{busy ? "Saving…" : live ? "Update" : "Publish"}</button>
        </div>
      </div>

      {saved && post ? (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl border border-hairline bg-paper px-4 py-3">
          <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden />
          <p className="flex-1 text-sm font-medium text-ink">{saved === "published" ? "Your post is live." : "Draft saved. Only admins can see it."}</p>
          {saved === "published" ? (
            <a href={`/blog/${fields.slug}`} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm">
              View post <ExternalLink className="size-3.5" aria-hidden />
            </a>
          ) : (
            <a href={`/blog/preview/${post.id}`} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
              Preview <ExternalLink className="size-3.5" aria-hidden />
            </a>
          )}
        </div>
      ) : null}

      {error ? <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">{error}</p> : null}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-4">
          <CoverPicker value={fields.featured_image} onChange={(src) => set("featured_image", src)} onError={setError} />
          <input
            aria-label="Title"
            value={fields.title}
            onChange={(event) => set("title", event.target.value)}
            maxLength={200}
            placeholder="Post title"
            className="w-full bg-transparent text-3xl font-bold tracking-[-0.03em] text-ink placeholder:text-ink-soft/60 focus:outline-none"
          />
          <textarea
            aria-label="Summary"
            value={fields.excerpt}
            onChange={(event) => set("excerpt", event.target.value)}
            maxLength={500}
            rows={2}
            placeholder="A one or two line summary. It shows on the blog and under the title."
            className="w-full resize-none bg-transparent text-base leading-relaxed text-ink-soft placeholder:text-ink-soft/60 focus:outline-none"
          />
          <PostBodyEditor value={fields.content} onChange={(value) => set("content", value)} onError={setError} />
        </div>

        <aside className="flex flex-col gap-5 rounded-2xl border border-hairline bg-paper p-5 lg:sticky lg:top-6">
          <div>
            <label className={label} htmlFor="blog-slug">Web address</label>
            <div className="flex h-11 items-center rounded-xl border border-hairline bg-paper pl-3 text-sm focus-within:border-ink/30 focus-within:ring-4 focus-within:ring-ink/5">
              <span className="shrink-0 text-ink-soft">/blog/</span>
              <input
                id="blog-slug"
                value={fields.slug}
                onChange={(event) => { setSlugTouched(true); set("slug", slugFromTitle(event.target.value) + (event.target.value.endsWith("-") ? "-" : "")); }}
                placeholder="your-post"
                className="h-full min-w-0 flex-1 bg-transparent pr-3 text-ink focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className={label} htmlFor="blog-category">Topic</label>
            <input id="blog-category" value={fields.category} onChange={(event) => set("category", event.target.value)} maxLength={80} placeholder="Growth tips" className={field} />
          </div>
          <div>
            <label className={label} htmlFor="blog-tags">Tags</label>
            <input id="blog-tags" value={fields.tags} onChange={(event) => set("tags", event.target.value)} placeholder="tiktok, hooks" className={field} />
          </div>

          <div className="border-t border-hairline pt-5">
            <p className="text-[13px] font-semibold text-ink">On Google</p>
            <div className="mt-3 rounded-xl bg-canvas p-3">
              <p className="truncate text-xs text-ink-soft">{host}/blog/{fields.slug || "your-post"}</p>
              <p className="mt-1 line-clamp-2 text-[15px] font-medium leading-snug text-[#1a0dab] dark:text-[#8ab4f8]">{searchTitle}</p>
              <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-ink-soft">{searchText}</p>
            </div>
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-[13px] font-semibold text-ink" htmlFor="blog-seo-title">Search title</label>
                <Counter value={fields.seo_title} best={60} />
              </div>
              <input id="blog-seo-title" value={fields.seo_title} onChange={(event) => set("seo_title", event.target.value)} maxLength={200} placeholder={fields.title || "Uses the title"} className={field} />
            </div>
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-[13px] font-semibold text-ink" htmlFor="blog-seo-desc">Search description</label>
                <Counter value={fields.seo_description} best={160} />
              </div>
              <textarea id="blog-seo-desc" value={fields.seo_description} onChange={(event) => set("seo_description", event.target.value)} maxLength={500} rows={3} placeholder="Uses the summary" className="w-full rounded-xl border border-hairline bg-paper px-3 py-2.5 text-sm text-ink placeholder:text-ink-soft focus:outline-none focus:border-ink/30 focus:ring-4 focus:ring-ink/5" />
            </div>
          </div>

          {post ? (
            <button type="button" disabled={busy} onClick={() => void onDelete()} className="btn btn-ghost btn-sm self-start text-destructive">
              Delete post
            </button>
          ) : null}
        </aside>
      </div>
      {dialog}
    </form>
  );
}
