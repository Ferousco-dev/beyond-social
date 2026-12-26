"use client";

import Link from "next/link";

import { FIX_NAME, fixHref, readSwaps } from "@/features/asset-library/fix";

import { partFixes } from "../core/part-fix.ts";
import type { ServerLongVideo } from "../core/server-long-video.ts";
import type { LongPart } from "../core/types.ts";
import { useStudio } from "../store/editor-store";

/** Takes the person to the file a clip was refused for. Gone once they have replaced it. */
export function LongVideoFix({ parts, video }: { parts: readonly LongPart[]; video: ServerLongVideo }) {
  const project = useStudio((state) => state.projectId);
  if (!project) return null;
  const swapped = readSwaps(project);
  const fixes = partFixes(parts, video).filter((one) => !swapped[one.media]);
  if (fixes.length === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {fixes.map((one) => (
        <Link key={one.media} href={fixHref({ ...one, project })} className="btn btn-primary btn-md">
          Change the {FIX_NAME[one.fix]}
        </Link>
      ))}
    </div>
  );
}
