/** Plain helpers for showing posts: page sizes, dates, topics and addresses. */

/** The most posts the API returns in one page; asking for more is refused. */
export const MAX_POSTS_PER_PAGE = 100;

export function postLimit(wanted: number): number {
  return Math.min(MAX_POSTS_PER_PAGE, Math.max(1, Math.floor(wanted)));
}

export function formatPostDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
}

/** A topic's address in the blog's filter, from its name. */
export function topicSlug(topic: string): string {
  return topic.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** Topics in the order they first appear, newest post first, without repeats. */
export function topicsOf(posts: readonly { readonly category: string }[]): string[] {
  const seen = new Map<string, string>();
  for (const post of posts) {
    const name = post.category.trim();
    if (name !== "" && !seen.has(topicSlug(name))) seen.set(topicSlug(name), name);
  }
  return [...seen.values()];
}

export function inTopic<T extends { readonly category: string }>(posts: readonly T[], slug: string | undefined): readonly T[] {
  return slug ? posts.filter((post) => topicSlug(post.category) === slug) : posts;
}

/** A web address part made from a title: what the admin form suggests as the slug. */
export function slugFromTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}
