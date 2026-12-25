import { type Route } from "next";
import Link from "next/link";
import { type ReactNode } from "react";

import { Clapperboard } from "@/components/icons";

import { groupNeeds } from "../group-video";
import { type LibraryAsset } from "../types";

/** Opens New Video with this asset already in the box, once it holds both a face and a place. */
export function GroupVideoButton({ id, items }: { id: string; items: readonly LibraryAsset[] }): ReactNode {
  if (groupNeeds(items)) return null;
  return (
    <Link href={`/dashboard/new?asset=${id}` as Route} className="btn btn-primary btn-sm">
      <Clapperboard aria-hidden />
      Make a video
    </Link>
  );
}
