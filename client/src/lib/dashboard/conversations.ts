import "server-only";

import { cache } from "react";
import { z } from "zod";

import { goApi } from "@/lib/go-api/client";

import { type SidebarProject } from "./data";

const projectsResponse = z.object({
  data: z.array(z.object({ id: z.string().uuid(), title: z.string(), updated_at: z.string(), has_poster: z.boolean().optional() })),
});

const SIDEBAR_ROWS = 40;

/** The person's projects, newest first. The sidebar and the page share one read. */
export const getProjects = cache(async () => {
  const result = await goApi("/api/v1/editor/projects?limit=60", projectsResponse);
  if (!result.ok) return { ok: false as const, message: result.message };
  return { ok: true as const, projects: [...result.data.data].sort((a, b) => b.updated_at.localeCompare(a.updated_at)) };
});

/** Recent video projects for the sidebar. */
export const getSidebarProjects = cache(async (): Promise<readonly SidebarProject[]> => {
  const result = await getProjects();
  if (!result.ok) return [];
  return result.projects
    .slice(0, SIDEBAR_ROWS)
    .map((item) => ({
      id: item.id,
      title: item.title || "Untitled project",
      href: `/editor/${item.id}`,
      kind: "video" as const,
      updatedAt: item.updated_at,
    }));
});
