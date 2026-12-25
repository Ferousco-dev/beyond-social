import { MAX_SHOTS, type MoreShot } from "./types.ts";

/** Where newly added places go: the empty Place slot first, then extra place shots, never past the most one video takes. */
export function placeNewPlaces(
  values: { readonly environmentAssetId: string; readonly moreShots: readonly MoreShot[]; readonly faceAssetId: string; readonly productAssetId: string },
  ids: readonly string[],
): { environmentAssetId: string; moreShots: MoreShot[] } {
  const queue = [...ids];
  const environmentAssetId = values.environmentAssetId !== "" ? values.environmentAssetId : (queue.shift() ?? "");
  const used = [values.faceAssetId, values.productAssetId, environmentAssetId].filter((id) => id !== "").length;
  const room = Math.max(0, MAX_SHOTS - used - values.moreShots.length);
  const added = queue.slice(0, room).map((assetId): MoreShot => ({ kind: "environment", assetId }));
  return { environmentAssetId, moreShots: [...values.moreShots, ...added] };
}

/** A saved place's name from its file: no extension, plain spaces, short. */
export function placeLabel(fileName: string, index: number): string {
  const base = fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 60);
  return base === "" ? `Place ${index + 1}` : base;
}
