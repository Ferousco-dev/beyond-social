"use client";

import { type Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode } from "react";

import { CircleDashed } from "@/components/icons";
import { useDraft } from "@/features/generate-form/continue-draft";
import { cn } from "@/lib/utils";

const NEW_VIDEO = "/dashboard/videos/new";

/** The video being set up in this browser, first under Your work, marked as not finished. */
export function SidebarDraftRow({ onNavigate }: { onNavigate?: () => void }): ReactNode {
  const draft = useDraft();
  const pathname = usePathname();
  if (!draft) return null;
  const title = draft.title || "Untitled video";
  const here = pathname === NEW_VIDEO;
  return (
    <li className="flex min-w-0 items-center">
      <Link
        href={NEW_VIDEO as Route}
        prefetch
        onClick={onNavigate}
        aria-current={here ? "page" : undefined}
        title={`Unfinished: ${title}`}
        className={cn(
          "flex min-h-9 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
          here ? "bg-cloud font-medium text-ink" : "text-ink-soft hover:bg-cloud hover:text-ink",
        )}
      >
        <CircleDashed className="size-3.5 shrink-0 text-primary" aria-label="Unfinished" />
        <span className="min-w-0 flex-1 truncate">{title}</span>
      </Link>
    </li>
  );
}
