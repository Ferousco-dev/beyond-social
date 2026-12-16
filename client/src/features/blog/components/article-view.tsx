import Link from "next/link";
import { type ReactNode } from "react";

import { ArrowLeft } from "@/components/icons";

import { BlogShell } from "./blog-shell";
import { MarkdownView } from "./markdown-view";
import { PostCard, PostCover, PostMeta, type CardPost } from "./post-card";

export type ArticlePost = CardPost & { readonly tags: readonly string[] };

/** A whole post page: the sky with its title, the cover, the text, its tags and more to read. */
export function ArticleView({ post, more = [], banner }: { readonly post: ArticlePost; readonly more?: readonly CardPost[]; readonly banner?: ReactNode }): ReactNode {
  return (
    <BlogShell
      hero={
        <>
          {banner}
          <Link href="/blog" className="blog-back">
            <ArrowLeft className="size-4" aria-hidden /> Blog
          </Link>
          {post.category !== "" ? <span className="blog-tag blog-tag-sky mt-6">{post.category}</span> : null}
          <h1 className="mt-4 max-w-[22ch] text-balance text-[2.3rem] font-bold leading-[1.06] tracking-[-0.04em] text-white sm:text-5xl">
            {post.title || "Untitled post"}
          </h1>
          {post.excerpt !== "" ? <p className="mt-5 max-w-[38em] text-pretty text-[16.5px] font-medium leading-relaxed text-white/80 sm:text-lg">{post.excerpt}</p> : null}
          <div className="blog-meta-sky mt-6"><PostMeta post={post} /></div>
        </>
      }
    >
      <article className="relative mx-auto -mt-16 w-full max-w-[760px] px-5 sm:-mt-24 sm:px-6">
        {post.featured_image !== "" ? <PostCover src={post.featured_image} alt={post.title} priority className="blog-article-cover" /> : null}
        <div className="mt-10 sm:mt-12">
          <MarkdownView source={post.content} />
        </div>
        {post.tags.length > 0 ? (
          <ul className="mt-10 flex flex-wrap gap-2" aria-label="Tags">
            {post.tags.map((tag) => <li key={tag} className="blog-tag">{tag}</li>)}
          </ul>
        ) : null}
      </article>

      {more.length > 0 ? (
        <section aria-labelledby="more-posts" className="mx-auto mt-24 w-full max-w-[1080px] px-5 sm:px-6">
          <h2 id="more-posts" className="text-2xl font-bold tracking-[-0.03em] text-ink">Keep reading</h2>
          <div className="blog-grid mt-6">
            {more.map((other) => <PostCard key={other.slug} post={other} />)}
          </div>
        </section>
      ) : null}
    </BlogShell>
  );
}
