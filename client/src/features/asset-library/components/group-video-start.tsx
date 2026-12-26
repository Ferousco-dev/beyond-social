import { type Route } from "next";
import Link from "next/link";
import { type ReactNode } from "react";

import { Clapperboard } from "@/components/icons";

import { startsVideo } from "../group-video";
import { type LibraryAsset } from "../types";

/** Opens New Video with these photos already in the box. Whoever has no person saved yet is asked for one there. */
export function GroupVideoButton({ id, items }: { id: string; items: readonly LibraryAsset[] }): ReactNode {
  if (!startsVideo(items)) return null;
  return (
    <Link href={`/dashboard/new?asset=${id}` as Route} className="btn btn-primary btn-sm">
      <Clapperboard aria-hidden />
      Make a video
    </Link>
  );
}
