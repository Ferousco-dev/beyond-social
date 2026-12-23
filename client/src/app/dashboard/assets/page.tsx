import { type Metadata } from "next";
import { type ReactNode } from "react";

import { listLibraryAssets, listLibraryGroups } from "@/features/asset-library/actions";
import { AssetLibrary } from "@/features/asset-library/components/asset-library";
import { listCast } from "@/features/cast/actions";
import { CastRow } from "@/features/cast/components/cast-row";
import { ContinueDraft } from "@/features/generate-form/continue-draft";

export const metadata: Metadata = { title: "Assets" };
export const dynamic = "force-dynamic";

/**
 * The asset library: faces, voices, products, places and music, each its own
 * item, grouped by person or product so a video can take a whole group at once.
 */
export default async function AssetsPage(): Promise<ReactNode> {
  const [library, groups, cast] = await Promise.all([listLibraryAssets(), listLibraryGroups(), listCast()]);

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-3xl">Assets</h1>
        <p className="mt-2 text-sm text-ink-soft">Everything you put in your videos.</p>
      </header>
      <ContinueDraft variant="assets" />
      <CastRow initial={cast} />

      {library.status !== "ok" ? (
        <p role="alert" className="mt-6 text-sm text-destructive">
          {library.status === "unconfigured" ? "The service is not available right now. Try again in a few minutes." : library.message}
        </p>
      ) : (
        <AssetLibrary initial={library.assets} initialGroups={groups} />
      )}
    </div>
  );
}
