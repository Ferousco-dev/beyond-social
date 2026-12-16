import { type Metadata } from "next";
import { type ReactNode } from "react";

import { BlogForm } from "@/features/blog/components/blog-form";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Admin · New post" };

export default function AdminBlogNewPage(): ReactNode {
  return <BlogForm siteUrl={env.NEXT_PUBLIC_APP_URL} />;
}
