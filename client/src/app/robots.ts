import { type MetadataRoute } from "next";

import { env } from "@/lib/env";
import { PRIVATE_PATHS } from "@/lib/seo/site";

/** Search engines may read every public page, never the signed-in app. */
export default function robots(): MetadataRoute.Robots {
  const base = env.NEXT_PUBLIC_APP_URL.replace(/\/$/u, "");
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: [...PRIVATE_PATHS] }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
