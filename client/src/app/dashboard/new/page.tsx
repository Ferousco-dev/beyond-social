import { type Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { readLibrary } from "@/features/asset-library/actions";
import { ProjectsGrid } from "@/features/dashboard/components/projects-grid";
import { VideoBox } from "@/features/new-video/components/video-box";
import { currentWeekPlan } from "@/features/new-video/week-plan-actions";
import { getCurrentUser } from "@/lib/dashboard/current-user";
import { getProjects } from "@/lib/dashboard/conversations";
import { firstName } from "@/lib/first-name";

export const metadata: Metadata = { title: "New Video" };

const RECENT = 3;

/** New Video: one box, what to start from, the week, then the last few videos. */
export default async function NewVideoPage({ searchParams }: { searchParams: Promise<{ asset?: string; pick?: string; link?: string }> }): Promise<ReactNode> {
  const [{ asset, pick, link }, user] = await Promise.all([searchParams, getCurrentUser()]);
  const saved = readLibrary();
  const name = firstName(user.name);

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pb-12 pt-[clamp(2.5rem,16vh,10rem)]">
      <h1 className="mb-7 text-center text-3xl font-semibold tracking-[-0.035em] text-ink sm:text-4xl">{name ? `What are we making, ${name}?` : "What are we making?"}</h1>
      <VideoBox name={name} key={`${asset ?? ""}|${pick ?? ""}|${link ?? ""}`} initialAsset={asset ?? null} initialPicks={typeof pick === "string" ? pick.split(",").filter(Boolean).slice(0, 20) : []} initialLink={link?.startsWith("https://") ? link : ""} week={currentWeekPlan()} saved={saved} />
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
