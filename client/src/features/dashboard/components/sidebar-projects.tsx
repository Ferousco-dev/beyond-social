"use client";

import { Suspense, use, useCallback, useRef, useState, type ReactNode } from "react";

import { playChime } from "@/lib/chime";
import { type SidebarProject } from "@/lib/dashboard/data";
import { justFinished, lookEvery, rowStatuses, type RowStatus } from "@/lib/dashboard/generating";
import { usePolling } from "@/lib/hooks/use-timers";

import { recentLongVideos } from "../generating-actions";

import { useDraft } from "@/features/generate-form/continue-draft";

import { SidebarDraftRow } from "./sidebar-draft-row";
import { SidebarProjectRow } from "./sidebar-project-row";

export function SidebarProjects({
  items,
  onNavigate,
  collapsed = false,
}: {
  items: Promise<readonly SidebarProject[]>;
  onNavigate?: () => void;
  collapsed?: boolean;
}): ReactNode {
  // Narrowed to icons there is no room for titles, so the list steps aside and the space stays.
  if (collapsed) return <div className="min-h-0 flex-1" />;
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-3 pt-5">
      <h2 className="px-3.5 pb-1.5 text-[14px] text-ink-soft">Your work</h2>
      {/* The page does not wait for these requests: the list fills in when they land. */}
      <Suspense fallback={<ProjectsSkeleton />}>
        <ProjectList items={items} onNavigate={onNavigate} />
      </Suspense>
    </div>
  );
}

function ProjectsSkeleton(): ReactNode {
  return (
    <ul className="space-y-1.5 px-2 pt-1" aria-hidden>
      {[0, 1, 2, 3, 4].map((row) => (
        <li key={row} className="h-7 animate-pulse rounded-lg bg-cloud" />
      ))}
    </ul>
  );
}

const NO_ROWS: ReadonlyMap<string, RowStatus> = new Map();

/** Which projects are being made and which just finished, kept current; a chime plays when one finishes. */
function useRowStatuses(): ReadonlyMap<string, RowStatus> {
  const [rows, setRows] = useState(NO_ROWS);
  const seen = useRef(NO_ROWS);
  const look = useCallback(async (): Promise<void> => {
    const videos = await recentLongVideos();
    if (videos === null) return;
    const next = rowStatuses(videos);
    if (justFinished(seen.current, next).length > 0) playChime();
    seen.current = next;
    setRows(next);
  }, []);
  usePolling(() => void look(), lookEvery(rows));
  return rows;
}

function ProjectList({ items, onNavigate }: { items: Promise<readonly SidebarProject[]>; onNavigate?: () => void }): ReactNode {
  const list = use(items);
  const statuses = useRowStatuses();
  const draft = useDraft();
  return list.length === 0 && !draft ? (
    <p className="px-2 py-1 text-xs text-ink-soft">Videos you make will appear here.</p>
  ) : (
    <ul className="space-y-0.5">
      <SidebarDraftRow onNavigate={onNavigate} />
      {list.map((item) => (
        <SidebarProjectRow key={`${item.kind}:${item.id}`} item={item} status={statuses.get(item.id)} onNavigate={onNavigate} />
      ))}
    </ul>
  );
}
