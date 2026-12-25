"use client";

import Link from "next/link";
import { useRef } from "react";

import { Select } from "@/components/ui/select";
import type { LibraryAsset } from "@/features/asset-library/types";
import { useLibrary } from "@/features/asset-library/use-library";

import { footageNotes, personPhoto, personVoice, pickedShots, unusedAssetNotes, videoShots } from "./asset-use";
import { knownLength, readLength } from "./footage-length";
import { AddPlaceButton } from "./add-place-button";
import { placeNewPlaces } from "./add-place";
import { ConversationTurns } from "./conversation-turns";
import { LibraryPicker } from "./library-picker";
import { shortestForShots, type Shot } from "./long-video";
import { splitsIntoParts } from "./scene-quotes";
import { AddShotButtons, MoreShots } from "./more-shots";
import { tourNote, tourOf } from "./tour";
import { isTalking, type GenerateFormValues } from "./types";

/**
 * Who and what appears, picked one by one from the saved library.
 * Nothing is uploaded here, so every video is made from labelled, consented
 * assets the person can reuse.
 */
export function StepAssets({
  values,
  onChange,
  copying = false,
}: {
  values: GenerateFormValues;
  onChange: (patch: Partial<GenerateFormValues>) => void;
  /** Made from a pasted video, where the new place matters most, so it can be added here even with none saved. */
  copying?: boolean;
}) {
  const library = useLibrary();
  const latestPick = useRef(0);

  if (library.status === "loading") {
    return (
      <div className="flex flex-col gap-4" aria-busy>
        <span className="sr-only">Loading your saved assets</span>
        {[0, 1, 2].map((row) => (
          <div key={row} className="h-10 animate-pulse rounded-[10px] bg-cloud" />
        ))}
      </div>
    );
  }
  if (library.status === "error") {
    return (
      <p role="alert" className="text-sm text-destructive">
        {library.message}
      </p>
    );
  }

  const assets = library.assets;

  // The clip starts from the face when there is one and it is not talking,
  // otherwise from the product, then the environment.
  function pick(patch: Partial<GenerateFormValues>, added: readonly LibraryAsset[] = []): void {
    const all = [...assets, ...added];
    // A recording only means something with a face to speak it, so taking the face away takes it too.
    if (patch.faceAssetId === "") patch = { ...patch, voiceAssetId: "" };
    const next = { ...values, ...patch };
    const usable = [next.faceAssetId, next.productAssetId, next.environmentAssetId, ...next.moreShots.map((shot) => shot.assetId)]
      .map((id) => all.find((asset) => asset.id === id))
      .filter((asset): asset is LibraryAsset => asset !== undefined && (asset.file_kind === "image" || isPlaceVideo(asset)));
    const shotsNow = (): Shot[] => pickedShots(usable.map((asset) => asset.id), all, knownLength);
    const photo = personPhoto(next.faceAssetId, all);
    const talking = isTalking({ ...next, personMediaId: photo });
    const firstFrameId = usable.find((asset) => asset.file_kind === "image")?.media_id ?? "";
    onChange({ ...patch, firstFrameId, personMediaId: photo, personVoiceMediaId: personVoice(photo, next.voiceAssetId, all), assetShots: talking ? [] : shotsNow() });
    const unread = usable.filter((asset) => isPlaceVideo(asset) && knownLength(asset.media_id) === undefined);
    if (talking || unread.length === 0) return;
    const ticket = latestPick.current + 1;
    latestPick.current = ticket;
    void Promise.all(unread.map((asset) => readLength(asset.media_id, asset.url))).then(() => {
      if (latestPick.current === ticket) onChange({ assetShots: shotsNow() });
    });
  }

  const notes = unusedAssetNotes(values, assets);
  const shots = videoShots(values);
  const tour = tourOf(shots);
  const needed = tour ? tour.seconds : shortestForShots(shots);
  const byMedia = (mediaId: string): LibraryAsset | undefined => assets.find((asset) => asset.media_id === mediaId);
  const tourNotes = tour
    ? tourNote(tour, {
        person: byMedia(tour.faceMediaId)?.label ?? "",
        unused: shots.flatMap((shot) => (shot.footageSeconds === undefined && shot.mediaId !== tour.faceMediaId ? [byMedia(shot.mediaId)?.label ?? "A picture"] : [])),
      })
    : [];
  const placeVideos = [values.environmentAssetId, ...values.moreShots.map((shot) => shot.assetId)]
    .map((id) => assets.find((asset) => asset.id === id))
    .filter((asset): asset is LibraryAsset => asset !== undefined && isPlaceVideo(asset));
  const allNotes = [
    ...tourNotes,
    ...notes,
    ...footageNotes(
      placeVideos.flatMap((asset) => {
        const seconds = knownLength(asset.media_id);
        return seconds === undefined ? [] : [{ label: asset.label, seconds }];
      }),
    ),
  ];
  const groups = library.groups.filter((group) => assets.some((asset) => asset.group_id === group.id));

  // A group fills the person, product and place. Their recording is left for them to choose,
  // because it would speak its own words instead of the script.
  function applyGroup(groupId: string): void {
    const first = (kind: string): string =>
      assets.find((asset) => asset.group_id === groupId && asset.kind === kind && (!(kind === "face" || kind === "voice") || asset.consent_at !== null))?.id ?? "";
    const face = first("face");
    pick({
      speakerMode: "single",
      faceAssetId: face,
      voiceAssetId: "",
      productAssetId: first("product") || values.productAssetId,
      environmentAssetId: first("environment") || values.environmentAssetId,
    });
  }
  const inGroup = (groupId: string): boolean =>
    [values.faceAssetId, values.productAssetId].some((id) => id !== "" && assets.find((asset) => asset.id === id)?.group_id === groupId);

  const currentGroup = groups.find((group) => inGroup(group.id))?.id ?? "";

  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-ink">Assets</h2>
        {values.speakerMode === "conversation" || isTalking(values) ? null : (
          <AddShotButtons
            shots={values.moreShots}
            assets={assets}
            used={[values.faceAssetId, values.productAssetId, values.environmentAssetId].filter((id) => id !== "").length}
            onChange={(moreShots) => pick({ moreShots })}
          />
        )}
      </div>
      {/* One person or a conversation is decided by the AI when it fills in the video, so nobody is asked. */}
      {values.speakerMode === "conversation" ? (
        <ConversationTurns assets={assets} turns={values.turns} onChange={(turns) => onChange({ turns })} />
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        {groups.length > 0 ? (
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="text-xs text-ink-soft">Group</span>
            <Select
              aria-label="Use a group"
              value={currentGroup}
              placeholder="Pick a group"
              options={groups.map((group) => ({ value: group.id, label: group.name }))}
              onValueChange={(groupId) => applyGroup(groupId)}
              className="h-10"
            />
          </div>
        ) : null}
        {values.speakerMode === "conversation" ? null : (
          <LibraryPicker kind="face" title="Person" assets={assets} value={values.faceAssetId} onChange={(asset) => pick({ faceAssetId: asset?.id ?? "" })} />
        )}
        {values.speakerMode !== "conversation" && values.faceAssetId !== "" ? (
          <LibraryPicker
            kind="voice"
            title="Their own recording"
            assets={assets}
            value={values.voiceAssetId}
            onChange={(asset) => pick({ voiceAssetId: asset?.id ?? "" })}
          />
        ) : null}
        <LibraryPicker kind="product" title="Product" assets={assets} value={values.productAssetId} onChange={(asset) => pick({ productAssetId: asset?.id ?? "" })} />
        <LibraryPicker kind="environment" title="Place" assets={assets} value={values.environmentAssetId} onChange={(asset) => pick({ environmentAssetId: asset?.id ?? "" })} />
      </div>
      {values.speakerMode === "conversation" || isTalking(values) ? null : (
        <MoreShots
          shots={values.moreShots}
          assets={assets}
          onChange={(moreShots) => pick({ moreShots })}
        />
      )}
      {copying && values.speakerMode !== "conversation" ? (
        <AddPlaceButton onAdded={(added) => pick(placeNewPlaces(values, added.map((asset) => asset.id)), added)} />
      ) : null}
      {splitsIntoParts(values.seconds, shots) && shots.length > 0 && values.seconds < needed ? (
        <p role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-soft">
          Needs at least {needed}s.
          <button type="button" onClick={() => onChange({ seconds: needed })} className="cursor-pointer font-medium text-primary underline underline-offset-2">
            Use {needed}s
          </button>
        </p>
      ) : null}
      {assets.length === 0 ? (
        <p className="text-xs text-ink-soft">
          Nothing saved yet.{" "}
          <Link href="/dashboard/assets" className="text-primary underline-offset-2 hover:underline">
            Add in Assets
          </Link>
        </p>
      ) : null}

      {allNotes.length > 0 ? (
        <div role="status" className="flex flex-col gap-1 rounded-xl border border-hairline bg-cloud/50 p-3 text-sm text-ink-soft">
          {allNotes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** A saved video of a place plays as it is in the video. */
function isPlaceVideo(asset: LibraryAsset): boolean {
  return asset.kind === "environment" && asset.file_kind === "video";
}
