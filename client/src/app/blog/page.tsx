import { type Metadata } from "next";
import Link from "next/link";
import { type ReactNode } from "react";

import { JsonLd } from "@/components/seo/json-ld";
import { BlogShell } from "@/features/blog/components/blog-shell";
import { PostCard } from "@/features/blog/components/post-card";
import { inTopic, topicSlug, topicsOf } from "@/features/blog/posts";
import { getPublishedPosts } from "@/features/blog/queries";
import { env } from "@/lib/env";
import { SITE_NAME } from "@/lib/seo/site";

const TITLE = "Blog";
const DESCRIPTION = "Ideas, guides and news on making short videos that grow your audience on TikTok, Instagram and YouTube.";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ topic?: string }> }): Promise<Metadata> {
  const { topic } = await searchParams;
  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: "/blog" },
    openGraph: { type: "website", title: `${TITLE} | ${SITE_NAME}`, description: DESCRIPTION, url: "/blog" },
    ...(topic ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function BlogPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }): Promise<ReactNode> {
  const [{ topic }, posts] = await Promise.all([searchParams, getPublishedPosts(100)]);
  const topics = topicsOf(posts);
  const shown = inTopic(posts, topic);
  const [featured, ...rest] = shown;
  const base = env.NEXT_PUBLIC_APP_URL.replace(/\/$/u, "");

  return (
    <BlogShell
      hero={
        <>
          <h1 className="text-[2.6rem] font-bold leading-[1.02] tracking-[-0.045em] text-white sm:text-6xl">Blog</h1>
          <p className="mt-5 max-w-[34em] text-pretty text-[16.5px] font-medium leading-relaxed text-white/80 sm:text-lg">{DESCRIPTION}</p>
        </>
      }
    >
      <JsonLd
        data={[{
          "@context": "https://schema.org",
          "@type": "Blog",
          name: `${SITE_NAME} Blog`,
          url: `${base}/blog`,
          description: DESCRIPTION,
          blogPost: posts.slice(0, 20).map((post) => ({ "@type": "BlogPosting", headline: post.title, url: `${base}/blog/${post.slug}`, ...(post.published_at ? { datePublished: post.published_at } : {}) })),
        }]}
      />
      <div className="relative z-10 mx-auto -mt-10 flex w-full max-w-[1080px] flex-col gap-6 px-5 sm:-mt-16 sm:px-6">
        {topics.length > 1 ? (
          <nav aria-label="Topics" className="blog-filters">
            <Link href="/blog" className="blog-filter" aria-current={topic ? undefined : "page"}>All</Link>
            {topics.map((name) => (
              <Link key={name} href={`/blog?topic=${topicSlug(name)}`} className="blog-filter" aria-current={topic === topicSlug(name) ? "page" : undefined}>
                {name}
              </Link>
            ))}
          </nav>
        ) : null}

        {featured ? (
          <>
            <PostCard post={featured} featured />
            {rest.length > 0 ? <div className="blog-grid">{rest.map((post) => <PostCard key={post.id} post={post} />)}</div> : null}
          </>
        ) : (
          <div className="blog-card items-center px-6 py-16 text-center">
            <p className="text-lg font-bold tracking-[-0.02em] text-ink">No posts yet</p>
            <p className="mt-2 text-[15px] text-ink-soft">The first one is on its way.</p>
          </div>
        )}
      </div>
    </BlogShell>
  );
}
