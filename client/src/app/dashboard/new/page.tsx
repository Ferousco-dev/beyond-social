import { type Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { readLibrary } from "@/features/asset-library/actions";
import { ProjectsGrid } from "@/features/dashboard/components/projects-grid";
import { VideoBox } from "@/features/new-video/components/video-box";
import { WEEKLY_IDEAS } from "@/features/new-video/week-plan";
import { currentWeekPlan } from "@/features/new-video/week-plan-actions";
import { getCurrentUser } from "@/lib/dashboard/current-user";
import { getProjects } from "@/lib/dashboard/conversations";

export const metadata: Metadata = { title: "New Video" };

const RECENT = 3;

/** New Video: one box, ideas for it, then the last few videos. */
export default async function NewVideoPage({ searchParams }: { searchParams: Promise<{ asset?: string; link?: string }> }): Promise<ReactNode> {
  const [{ asset, link }, user] = await Promise.all([searchParams, getCurrentUser()]);
  const saved = readLibrary();
  const first = user.name.trim().split(/\s+/u)[0] ?? "";
  const name = first.charAt(0).toUpperCase() + first.slice(1);

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pb-12 pt-[clamp(2.5rem,16vh,10rem)]">
      <h1 className="mb-7 text-center text-3xl font-semibold tracking-[-0.035em] text-ink sm:text-4xl">{name ? `What are we making, ${name}?` : "What are we making?"}</h1>
      <VideoBox key={`${asset ?? ""}|${link ?? ""}`} initialAsset={asset ?? null} initialLink={link?.startsWith("https://") ? link : ""} week={WEEKLY_IDEAS ? currentWeekPlan() : null} saved={saved} />
      <Suspense fallback={null}>
        <RecentVideos />
      </Suspense>
    </div>
  );
}

async function RecentVideos(): Promise<ReactNode> {
  const result = await getProjects();
  if (!result.ok || result.projects.length === 0) return null;
  const recent = result.projects
    .slice(0, RECENT)
    .map((item) => ({ id: item.id, title: item.title || "Untitled project", updatedAt: item.updated_at, hasPoster: item.has_poster === true }));
  return (
    <section aria-labelledby="recent-heading" className="mt-14">
      <div className="flex items-center justify-between gap-3 text-sm text-ink-soft">
        <h2 id="recent-heading">Recent videos</h2>
        <Link href="/dashboard/projects" className="hover:text-ink">
          View all
        </Link>
      </div>
      <div className="-mt-3">
        <ProjectsGrid projects={recent} />
      </div>
    </section>
  );
}
