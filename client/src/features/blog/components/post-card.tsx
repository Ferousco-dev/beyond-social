import Image from "next/image";
import Link from "next/link";
import { type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { readingMinutes } from "../markdown";
import { formatPostDate } from "../posts";

export type CardPost = {
  readonly slug: string;
  readonly title: string;
  readonly excerpt: string;
  readonly category: string;
  readonly content: string;
  readonly featured_image: string;
  readonly published_at?: string | null;
};

/** A post's cover, or the brand mark on the sky when it has none. */
export function PostCover({ src, alt, priority = false, className }: { readonly src: string; readonly alt: string; readonly priority?: boolean; readonly className?: string }): ReactNode {
  return (
    <div className={cn("blog-art", className)}>
      {src !== "" ? (
        <Image src={src} alt={alt} fill unoptimized priority={priority} sizes="(min-width: 1024px) 560px, 100vw" className="object-cover" />
      ) : (
        <span className="blog-art-mark" aria-hidden>
          <Image src="/brand/logo-b-navy.png" alt="" width={338} height={404} className="h-9 w-auto" />
        </span>
      )}
    </div>
  );
}

export function PostMeta({ post }: { readonly post: Pick<CardPost, "content" | "published_at"> }): ReactNode {
  const date = formatPostDate(post.published_at);
  return (
    <p className="blog-meta">
      {date !== "" ? <time dateTime={post.published_at ?? undefined}>{date}</time> : null}
      {date !== "" ? <span aria-hidden>·</span> : null}
      <span>{readingMinutes(post.content)} min read</span>
    </p>
  );
}

/** One post in the blog list. The newest post is drawn larger, side by side with its cover. */
export function PostCard({ post, featured = false }: { readonly post: CardPost; readonly featured?: boolean }): ReactNode {
  return (
    <Link href={`/blog/${post.slug}`} className={cn("blog-card group", featured && "blog-card-featured")}>
      <PostCover src={post.featured_image} alt="" priority={featured} />
      <div className="blog-card-body">
        {post.category !== "" ? <span className="blog-tag">{post.category}</span> : null}
        <h2 className={cn("blog-card-title", featured && "blog-card-title-lg")}>{post.title}</h2>
        {post.excerpt !== "" ? <p className="blog-card-excerpt">{post.excerpt}</p> : null}
        <PostMeta post={post} />
      </div>
    </Link>
  );
}
