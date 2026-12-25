"use client";

import { type ReactNode } from "react";

import { PlatformLogo } from "@/components/brand/platform-logo";
import { ImageIcon } from "@/components/icons";
import { useLibrary } from "@/features/asset-library/use-library";

import { CAMERA_KINDS } from "./camera-kinds";
import { STYLE_CARDS } from "./look-art";
import { type GenerateFormValues } from "./types";

const LOGO: Readonly<Record<string, string>> = { TikTok: "tiktok", "Instagram Reels": "instagram" };

const lengthLabel = (seconds: number): string => (seconds >= 60 && seconds % 30 === 0 ? `${seconds / 60} min` : `${seconds}s`);

function Row({ name, children, strong = false }: { name: string; children: ReactNode; strong?: boolean }): ReactNode {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2.5 text-[13px]">
      <dt className={strong ? "font-medium text-ink" : "text-ink-soft"}>{name}</dt>
      <dd className="min-w-0 truncate text-right font-medium tabular-nums text-ink">{children}</dd>
    </div>
  );
}

/**
 * The video as it stands, beside the form: the first picture it shows, each
 * choice made so far, what it costs, and the button that makes it.
 */
export function VideoSummary({
  values,
  cost,
  balance,
  reference = null,
  player = null,
  children,
}: {
  values: GenerateFormValues;
  cost: number | null;
  balance: number | null;
  /** The video being copied, played in place of the cover so the person sees what they will get. */
  reference?: string | null;
  /** The pasted video in its own site's player, shown at once while our copy is not ready. */
  player?: string | null;
  children: ReactNode;
}): ReactNode {
  const library = useLibrary();
  const assets = library.status === "ready" ? library.assets : [];
  const placeIds = [values.environmentAssetId, ...values.moreShots.filter((shot) => shot.kind === "environment").map((shot) => shot.assetId)].filter((id) => id !== "");
  const cover = [...placeIds, values.faceAssetId].map((id) => assets.find((asset) => asset.id === id)).find((asset) => asset?.file_kind === "image" && asset.url);
  const logo = LOGO[values.platform];
  const title = values.title.trim() || values.objective.trim();
  const look = STYLE_CARDS.find((card) => card.value === values.visualStyle)?.label ?? (values.visualStyle.trim() === "" ? "AI picks" : "Your own");
  const camera = CAMERA_KINDS.find((kind) => kind.value === values.camera)?.label ?? "";
  const short = cost !== null && balance !== null && cost > balance ? cost - balance : 0;

  return (
    <aside aria-label="Your video" className="overflow-hidden rounded-2xl border border-hairline bg-paper">
      <div className="relative aspect-[4/5] overflow-hidden bg-cloud">
        <span className="absolute inset-0 grid place-items-center text-ink-soft/50">
          <ImageIcon className="size-8" aria-hidden />
        </span>
        {reference ? (
          <video src={reference} controls loop playsInline preload="metadata" aria-label="The video being copied" className="absolute inset-0 z-10 size-full bg-black object-contain" />
        ) : player ? (
          <iframe src={player} title="The video being copied" allow="autoplay; encrypted-media; picture-in-picture" className="absolute inset-0 size-full border-0" />
        ) : cover?.url ? (
          <span aria-hidden className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${JSON.stringify(cover.url)})` }} />
        ) : null}
        <span className="pointer-events-none absolute left-2.5 top-2.5 z-20 inline-flex h-7 items-center gap-1.5 rounded-full bg-black/60 px-2.5 text-xs font-medium text-white">
          {logo ? <PlatformLogo platform={logo} colour={false} className="size-3" /> : null}
          <span className="tabular-nums">{values.aspectRatio}</span>
        </span>
        {title && !reference ? (
          <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-3 pb-3 pt-10">
            <span className="line-clamp-2 text-sm font-medium leading-snug text-white">{title}</span>
          </span>
        ) : null}
      </div>

      <div className="px-4 py-1.5">
        <dl className="divide-y divide-hairline">
          <Row name="Length">{lengthLabel(values.seconds)}</Row>
          <Row name="Look">{look}</Row>
          <Row name="Camera">{camera}</Row>
          <Row name="Places">{placeIds.length}</Row>
          {cost !== null ? (
            <Row name="Cost" strong>
              <span className={short > 0 ? "text-destructive" : undefined}>{cost} credits</span>
            </Row>
          ) : null}
          {balance !== null ? (
            <Row name="You have" strong>
              {balance} credits
            </Row>
          ) : null}
        </dl>
        {short > 0 ? (
          <p role="status" className="mb-2 truncate rounded-full bg-destructive/10 px-3 py-1.5 text-center text-xs tabular-nums text-destructive">
            {short} more credits needed
          </p>
        ) : null}
        <div className="pb-2.5 pt-1.5 [&>button]:w-full">{children}</div>
      </div>
    </aside>
  );
}
