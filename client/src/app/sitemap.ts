import { type MetadataRoute } from "next";

import { getPublishedPosts } from "@/features/blog/queries";
import { env } from "@/lib/env";
import { PUBLIC_PAGES } from "@/lib/seo/site";

/** Every public page and published article, so search engines find them all. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = env.NEXT_PUBLIC_APP_URL.replace(/\/$/u, "");
  const posts = await getPublishedPosts(200).catch(() => []);
  return [
    ...PUBLIC_PAGES.map((page) => ({ url: `${base}${page.path}`, changeFrequency: page.changeFrequency, priority: page.priority })),
    ...posts.map((post) => ({
      url: `${base}/blog/${post.slug}`,
      ...(post.published_at ? { lastModified: new Date(post.published_at) } : {}),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}
