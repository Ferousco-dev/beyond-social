import { type Metadata } from "next";
import { notFound } from "next/navigation";
import { type ReactNode } from "react";

import { JsonLd } from "@/components/seo/json-ld";
import { ArticleView } from "@/features/blog/components/article-view";
import { getPublishedPost, getPublishedPosts } from "@/features/blog/queries";
import { env } from "@/lib/env";
import { SITE_NAME } from "@/lib/seo/site";
import { type GoBlogPost } from "@/lib/go-api/schemas";

type Params = { params: Promise<{ slug: string }> };

function absolute(src: string): string {
  return src.startsWith("/") ? `${env.NEXT_PUBLIC_APP_URL.replace(/\/$/u, "")}${src}` : src;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) return { title: "Blog" };
  const title = post.seo_title !== "" ? post.seo_title : post.title;
  const description = post.seo_description !== "" ? post.seo_description : post.excerpt;
  const images = post.featured_image !== "" ? [{ url: absolute(post.featured_image), alt: post.title }] : undefined;
  return {
    title,
    description,
    alternates: { canonical: `/blog/${post.slug}` },
    ...(post.tags.length > 0 ? { keywords: [...post.tags] } : {}),
    openGraph: {
      type: "article",
      title,
      description,
      url: `/blog/${post.slug}`,
      ...(post.published_at ? { publishedTime: post.published_at } : {}),
      modifiedTime: post.updated_at,
      ...(post.category !== "" ? { section: post.category } : {}),
      ...(post.tags.length > 0 ? { tags: [...post.tags] } : {}),
      ...(images ? { images } : {}),
    },
    twitter: { card: images ? "summary_large_image" : "summary", title, description, ...(images ? { images: images.map((image) => image.url) } : {}) },
  };
}

function structuredData(post: GoBlogPost): Record<string, unknown>[] {
  const base = env.NEXT_PUBLIC_APP_URL.replace(/\/$/u, "");
  const url = `${base}/blog/${post.slug}`;
  return [
    {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: post.title,
      description: post.seo_description !== "" ? post.seo_description : post.excerpt,
      url,
      mainEntityOfPage: url,
      ...(post.featured_image !== "" ? { image: absolute(post.featured_image) } : {}),
      ...(post.published_at ? { datePublished: post.published_at } : {}),
      dateModified: post.updated_at,
      ...(post.tags.length > 0 ? { keywords: post.tags.join(", ") } : {}),
      ...(post.category !== "" ? { articleSection: post.category } : {}),
      author: { "@type": "Organization", name: SITE_NAME, url: base },
      publisher: { "@type": "Organization", name: SITE_NAME, url: base, logo: { "@type": "ImageObject", url: `${base}/brand/logo-b-navy.png` } },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: base },
        { "@type": "ListItem", position: 2, name: "Blog", item: `${base}/blog` },
        { "@type": "ListItem", position: 3, name: post.title, item: url },
      ],
    },
  ];
}

export default async function BlogPostPage({ params }: Params): Promise<ReactNode> {
  const { slug } = await params;
  const [post, all] = await Promise.all([getPublishedPost(slug), getPublishedPosts(12)]);
  if (!post) notFound();
  const sameTopic = all.filter((other) => other.slug !== post.slug && post.category !== "" && other.category === post.category);
  const more = [...sameTopic, ...all.filter((other) => other.slug !== post.slug && !sameTopic.includes(other))].slice(0, 2);

  return (
    <>
      <JsonLd data={structuredData(post)} />
      <ArticleView post={post} more={more} />
    </>
  );
}

export async function generateStaticParams(): Promise<{ slug: string }[]> {
  const posts = await getPublishedPosts(100);
  return posts.map((post) => ({ slug: post.slug }));
}
