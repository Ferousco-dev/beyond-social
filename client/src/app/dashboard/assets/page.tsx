import { type Metadata } from "next";
import { type ReactNode } from "react";

import { listLibraryAssets, listLibraryGroups } from "@/features/asset-library/actions";
import { AssetLibrary } from "@/features/asset-library/components/asset-library";
import { fixSchema } from "@/features/asset-library/fix";
import { listCast } from "@/features/cast/actions";
import { CastRow } from "@/features/cast/components/cast-row";
import { getCurrentUser } from "@/lib/dashboard/current-user";
import { firstName } from "@/lib/first-name";

export const metadata: Metadata = { title: "Assets" };
export const dynamic = "force-dynamic";

/**
 * Everything a video is made from, one card per asset.
 */
export default async function AssetsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<ReactNode> {
  const fix = fixSchema.safeParse(await searchParams);
  const [library, groups, cast, user] = await Promise.all([listLibraryAssets(), listLibraryGroups(), listCast(), getCurrentUser()]);

  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
      {library.status !== "ok" ? (
        <p role="alert" className="mt-6 text-sm text-destructive">
          {library.status === "unconfigured" ? "The service is not available right now. Try again in a few minutes." : library.message}
        </p>
      ) : (
        <AssetLibrary initial={library.assets} initialGroups={groups} fix={fix.success ? fix.data : null} name={firstName(user.name)} />
      )}
      <CastRow initial={cast} />
    </div>
  );
}
