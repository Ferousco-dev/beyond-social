import { type LibraryAsset } from "@/features/asset-library/types";
import { readyLibrary } from "@/features/asset-library/use-library";
import { personPhoto, personVoice, pickedShots, videoShots } from "@/features/generate-form/asset-use";
import { valuesFromBrief } from "@/features/generate-form/autofill";
import { autofillVideo } from "@/features/generate-form/autofill-actions";
import { knownLength, readLength } from "@/features/generate-form/footage-length";
import { spokenText } from "@/features/generate-form/pacing";
import { longSetting, longStory } from "@/features/generate-form/start-generation";
import { onScreenOf } from "@/features/generate-form/review-plan";
import { tourOf } from "@/features/generate-form/tour";
import { EMPTY_FORM, MAX_IDEA, type GenerateFormValues } from "@/features/generate-form/types";
import { adjustLines, planLong } from "@/features/studio/assist-actions";

import { type AnalysisContent } from "@/features/new-video/actions";
import { angleFor, filmedLike, filmedLikeOf, inRooms, lengthOf, onCamera, orderedLike, piecesOf, shapeOf, vibeOf, type Copied, type Piece } from "./copy-reference";
import { eachPicture, evenLines, linesFrom, reslot, slotsOf, TALKING, totalSeconds, type CheckLine, type HandEdit, type Slot } from "./lines";
import { autoLength } from "./cuts";
import { secondTry } from "./second-try";
import { type CheckAsk } from "./saved";
import { movesOf } from "@/features/moves/moves-of";
import { watchReference } from "./watch-reference";
import { languageFor, languageRule } from "./language.ts";
import { keepWays } from "./ways.ts";

export type Written = { readonly ok: true; readonly values: GenerateFormValues; readonly lines: readonly CheckLine[]; readonly copied: Copied | null } | { readonly ok: false; readonly message: string; readonly code?: string };

/** What the planner is told each picture shows, from the names the person gave them. */
export function namesOf(slots: readonly Slot[], assets: readonly LibraryAsset[]): string[] {
  return slots.map((slot) => {
    const asset = assets.find((item) => item.media_id === slot.mediaId);
    if (!asset) return "";
    if (slot.inRoom) return `${asset.label}, with the person in that place, ${TALKING}`;
    return asset.kind === "face" ? `${asset.label}, ${TALKING}` : asset.label;
  });
}

/** What the lines need from a watched video. Scenes without times cannot be placed, so they are left out. */
function copiedFrom({ analysis, mediaId }: { readonly analysis: AnalysisContent; readonly mediaId?: string }): Copied {
  const scenes = analysis.scenes.flatMap((scene) => (scene.start === undefined || scene.end === undefined ? [] : [{ start: scene.start, end: scene.end, moves: [scene.shot, scene.camera].map((part) => part.trim()).filter(Boolean).join(", "), presenter: onCamera(scene.presenter), filmIt: scene.filmIt ?? "" }]));
  const filmedLike = filmedLikeOf(analysis);
  return { ...(mediaId ? { mediaId } : {}), ...(filmedLike ? { filmedLike } : {}), seconds: lengthOf(analysis.seconds, scenes), vibe: vibeOf(analysis), scenes };
}

/** Each line's picture, with how the reference films that moment, so what happens on screen follows it. */
function notesOf(slots: readonly Slot[], assets: readonly LibraryAsset[], pieces: readonly Piece[] | null): string[] {
  return namesOf(slots, assets).map((name, index) => filmedLike(name, pieces?.[index], name.endsWith(TALKING)));
}

/**
 * Who and what is in each clip. With a reference, the person is inside the
 * rooms where it shows someone; when it shows nobody their own line is kept
 * for last. A video of one clip has no room for a line of their own, so they
 * are filmed in the room.
 */
function filmedAs(pictures: readonly string[], seconds: number, copied: Copied | null, person: string): readonly Slot[] {
  const rooms = reslot(pictures.filter((mediaId) => mediaId !== person).map((mediaId) => ({ mediaId })), seconds, copied);
  const all = reslot(pictures.map((mediaId) => ({ mediaId })), seconds, copied);
  if (copied) return inRooms(rooms, copied) ?? (all.length === 1 ? rooms : orderedLike(all, copied, person));
  return all.length === 1 && rooms.length > 0 ? rooms.map((room) => ({ ...room, inRoom: true })) : all;
}

/** The look every line shares, with how the reference feels. */
function lookOf(values: GenerateFormValues, copied: Copied | null): string {
  return [longSetting(values), languageRule(values.language), copied?.vibe ?? ""].filter(Boolean).join("\n");
}

function withPieces(slots: readonly Slot[], copied: Copied | null, pieces: readonly Piece[] | null, person: string): Slot[] {
  return slots.map(({ likeCamera: _, ...slot }, index) => {
    const angle = angleFor(pieces?.[index], onScreenOf(slot, person) === "person");
    const from = pieces?.[index]?.from;
    return { ...slot, ...(copied?.filmedLike ? { filmedLike: copied.filmedLike } : {}), ...(angle ? { likeCamera: angle } : {}), ...(copied?.mediaId && from !== undefined ? { copyFrom: from } : {}) };
  });
}

/**
 * Writes the video from what was sent: the script first, then the words for
 * each picture. Who is in it, their voice and the pictures are only ever the
 * ones the person picked.
 */
export async function writeVideo(ask: CheckAsk, alive: () => boolean): Promise<Written> {
  const library = await readyLibrary();
  if (library.status !== "ready") return { ok: false, message: library.status === "error" ? library.message : "Your assets did not load. Try again." };
  const assets = library.assets;
  const has = (id: string | undefined): string => assets.find((asset) => asset.id === id)?.id ?? "";
  const face = has(ask.pack.face);
  const voice = has(ask.pack.voice);
  const places = (ask.pack.places ?? []).map(has).filter((id) => id !== "");
  const photo = personPhoto(face, assets);
  if (photo === "" || places.length === 0) return { ok: false, message: "The photos you picked are not in your assets any more. Pick them again on New Video." };

  const videos = assets.filter((asset) => places.includes(asset.id) && asset.file_kind === "video");
  await Promise.all(videos.map((asset) => readLength(asset.media_id, asset.url)));
  const assetShots = eachPicture(pickedShots([face, ...places], assets, knownLength));
  const picked: Partial<GenerateFormValues> = {
    speakerMode: "single",
    aspectRatio: ask.pack.ratio ?? EMPTY_FORM.aspectRatio,
    faceAssetId: face,
    voiceAssetId: voice,
    productAssetId: "",
    environmentAssetId: places[0] ?? "",
    firstFrameId: photo,
    personMediaId: photo,
    personVoiceMediaId: personVoice(photo, voice, assets),
    assetShots,
  };
  const shots = videoShots({ firstFrameId: photo, assetShots });
  const pictures = shots.map((shot) => shot.mediaId);
  const ownFootage = tourOf(assetShots) !== null;
  if (!ownFootage && pictures.every((mediaId) => mediaId === photo)) return { ok: false, message: "The videos you picked are too short or could not be opened. Pick another on New Video." };

  if (ask.reference?.mediaId && !ownFootage) void movesOf(ask.reference.mediaId);
  const watched = ask.reference ? await watchReference(ask.reference, alive) : null;
  if (watched && !watched.ok) return watched;
  const copied = watched && !ownFootage ? copiedFrom(watched) : null;
  if (copied?.mediaId) void movesOf(copied.mediaId);
  const idea = watched ? `${ask.idea}\n\n${shapeOf(watched.analysis)}`.slice(0, MAX_IDEA) : ask.idea;
  const fixed = ownFootage ? totalSeconds(slotsOf(0, shots)) : (ask.seconds ?? (copied && copied.seconds > 0 ? autoLength(copied.seconds, pictures.length - 1) : 0));

  const filled = await secondTry(() => autofillVideo(idea, fixed, [], "", "", ask.key, [face, voice, ...places].filter((id) => id !== "")));
  if (!filled.ok) return filled;
  const length = fixed > 0 ? fixed : autoLength(filled.brief.seconds, pictures.length);
  const filmed = ownFootage ? slotsOf(length, shots) : filmedAs(pictures, length, copied, photo);
  const pieces = copied ? piecesOf(copied, filmed.map((slot) => slot.seconds)) : null;
  const slots = withPieces(filmed, copied, pieces, photo);
  const seconds = totalSeconds(slots);
  const start: GenerateFormValues = { ...EMPTY_FORM, idea: ask.idea };
  const brief = { ...start, ...valuesFromBrief(start, filled.brief), ...picked, seconds };
  const values = { ...brief, language: languageFor(filled.brief.language, ask.idea), continuity: brief.continuity.trim() || "The same person, clothes and light in every part." };

  const names = namesOf(slots, assets);
  const plan = () => planLong({ setting: lookOf(values, copied), story: longStory(values), seconds: slots.map((slot) => slot.seconds), rooms: notesOf(slots, assets, pieces), tour: ownFootage, person: photo, pictures: slots.map((slot) => slot.mediaId) }).catch(() => null);
  const planned = (await plan()) ?? (await plan());
  return { ok: true, values, lines: planned ? linesFrom(slots, planned) : evenLines(slots, spokenText(values) || longStory(values), names), copied };
}

/** Changes the words the way the person asked, or for a new length. Null when it could not be done. */
export async function rewrite(input: { readonly values: GenerateFormValues; readonly lines: readonly CheckLine[]; readonly assets: readonly LibraryAsset[]; readonly change: string; readonly seconds: number; readonly copied: Copied | null }): Promise<readonly CheckLine[] | null> {
  const { values, lines, assets, seconds, copied } = input;
  const resized = seconds !== totalSeconds(lines);
  const plain: readonly Slot[] = resized ? filmedAs(lines.some((line) => line.inRoom) ? [...new Set([values.personMediaId, ...lines.map((line) => line.mediaId)])] : lines.map((line) => line.mediaId), seconds, copied, values.personMediaId) : lines;
  const pieces = copied ? piecesOf(copied, plain.map((slot) => slot.seconds)) : null;
  const slots = pieces ? withPieces(plain, copied, pieces, values.personMediaId) : plain;
  const said = lines.map((line) => line.says.trim()).filter(Boolean).join("\n");
  const change = [input.change.trim(), resized ? "Fit the words to the new length of each part." : ""].filter(Boolean).join(" ");
  const planned = await planLong({
    setting: lookOf(values, copied),
    story: said || longStory(values),
    seconds: slots.map((slot) => slot.seconds),
    rooms: notesOf(slots, assets, pieces),
    tour: tourOf(values.assetShots) !== null,
    change,
    person: values.personMediaId,
    pictures: slots.map((slot) => slot.mediaId),
  }).catch(() => null);
  if (!planned) return null;
  return keepWays(linesFrom(
    slots.map(({ mediaId, seconds: length, trimIn, copyFrom, inRoom, filmedLike: like, likeCamera }) => ({ mediaId, seconds: length, ...(likeCamera ? { likeCamera } : {}), ...(like ? { filmedLike: like } : {}), ...(inRoom ? { inRoom } : {}), ...(trimIn === undefined ? {} : { trimIn }), ...(copyFrom === undefined ? {} : { copyFrom }) })),
    planned,
  ), lines);
}

/** Fits the shots and words around an edit made by hand. The pictures and lengths never move. Null when it could not be done. */
export async function adjust(input: { readonly values: GenerateFormValues; readonly lines: readonly CheckLine[]; readonly assets: readonly LibraryAsset[]; readonly edit: HandEdit }): Promise<readonly CheckLine[] | null> {
  const { values, lines, assets, edit } = input;
  const names = namesOf(lines, assets);
  const tour = tourOf(values.assetShots) !== null;
  const fitted = await adjustLines({ lines: lines.map((line, index) => ({ shows: line.shows, says: line.says, seconds: line.seconds, picture: names[index] ?? "" })), ...edit, tour }).catch(() => null);
  return fitted && lines.map((line, index) => {
    const says = fitted[index]?.says ?? line.says;
    return { ...line, shows: fitted[index]?.shows ?? line.shows, says, talk: says !== "" && (tour || (names[index] ?? "").endsWith(TALKING)) };
  });
}
