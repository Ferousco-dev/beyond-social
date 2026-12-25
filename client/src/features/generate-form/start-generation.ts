import { cameraLine } from "./camera-kinds.ts";
import { createConversation, createLiveAvatar, quoteLiveAvatar } from "@/features/live-avatar-flow/actions";
import { planLong, startScene, startVoice } from "@/features/studio/assist-actions";
import type { LongPart, ProjectGeneration } from "@/features/studio/core/types";

import { outcomeUnknown } from "./attempt";
import { avatarDirection, buildAvatarScript, buildPrompt } from "./brief";
import { partsFromPlan, planLongVideo, planShots, shareOut, spokenPrompt, wordsOf, type LongPart as PlanPart, type ShotPart } from "./long-video";
import { onScreenOf, shotOf, type DraftPart } from "./review-plan";
import { fitWords, roomsFor, tourOf, tourParts, type Tour } from "./tour";
import { watchTour } from "./tour-watch";
import { shotBriefs, usableShots } from "./shot-plan";
import { hasSound } from "./pacing";
import { clipQuote, splitsIntoParts } from "./scene-quotes";
import { keptPerson, keptVoice, roomPhotos, videoShots } from "./asset-use";
import { isTalking, type GenerateFormValues } from "./types";

export type VideoKind = "clip" | "talking" | "conversation";

export function videoKind(values: GenerateFormValues): VideoKind {
  if (values.speakerMode === "conversation") return "conversation";
  return isTalking(values) ? "talking" : "clip";
}

/** What the video is made from: the clip prompt, or the words that are spoken. */
export function scriptOf(values: GenerateFormValues): string {
  switch (videoKind(values)) {
    case "conversation":
      return values.turns.map((turn, index) => `Turn ${index + 1}: ${turn.words.trim()}`).join("\n");
    case "talking":
      return buildAvatarScript(values);
    case "clip":
      return buildPrompt(values);
  }
}

/** Whether the clips are made with sound. */
export function clipSound(values: GenerateFormValues): boolean {
  return hasSound(values);
}

function spokenVoice(values: GenerateFormValues, sound: boolean): { voiceMediaId?: string } {
  const { personVoiceMediaId } = keptVoice(values, sound);
  return personVoiceMediaId ? { voiceMediaId: personVoiceMediaId } : {};
}

/** Whether the planner may give the parts words, so the price is the most it can be rather than exact. */
export function mayTalk(values: GenerateFormValues): boolean {
  return videoKind(values) === "clip" && splitsIntoParts(values.seconds, videoShots(values)) && values.continuity.trim() !== "";
}

/** The credit cost: one clip, one talking video, or one talking video per turn. */
export async function quoteGeneration(values: GenerateFormValues): Promise<number | null> {
  switch (videoKind(values)) {
    case "conversation":
      return quoteLiveAvatar({ voiceAssetIds: values.turns.map((turn) => turn.voiceAssetId) });
    case "talking":
      return quoteLiveAvatar({ voiceAssetIds: [values.voiceAssetId] });
    case "clip":
      return clipQuote(values.seconds, clipSound(values), videoShots(values), mayTalk(values));
  }
}

/** What every part of a long video shares: the look, the place and the people, not the story. */
export function longSetting(values: GenerateFormValues): string {
  return [
    values.objective !== "" ? `Objective: ${values.objective}` : "",
    values.visualStyle,
    cameraLine(values.camera),
    values.environment !== "" ? `Setting: ${values.environment}` : "",
    values.contentKind !== "" ? `${values.contentKind} video` : "",
    values.product !== "" ? `Featuring: ${values.product}` : "",
    values.tone !== "" ? `Tone: ${values.tone}` : "",
    values.language !== "" ? `In ${values.language}` : "",
  ]
    .map((part) => part.trim())
    .filter((part) => part !== "")
    .join("\n");
}

/** The story of a long video, in order: the opening, the scenes, what is said and the closing line. */
export function longStory(values: GenerateFormValues): string {
  return [values.hook, values.scenes, values.dialogue, values.cta].map((part) => part.trim()).filter((part) => part !== "").join("\n");
}

type FirstPart = {
  readonly key: string;
  readonly prompt: string;
  readonly seconds: number;
  readonly says?: string;
  readonly talk?: boolean;
  readonly spoken?: boolean;
  readonly voiceKey?: string;
  readonly imageMediaId?: string;
  readonly personMediaId?: string;
  readonly personVoiceMediaId?: string;
  readonly placeMediaIds?: readonly string[];
  readonly onScreen?: "person" | "place";
  readonly shots?: readonly { readonly prompt: string; readonly seconds: number }[];
};

type FirstStart =
  | { readonly ok: true; readonly jobId: string; readonly change: { readonly state: "running" | "pending"; readonly jobId?: string; readonly voiceJobId?: string } }
  | { readonly ok: false; readonly message: string; readonly code?: string };

/**
 * Starts the first part of a long video the way the editor starts the rest:
 * a talking part with its voice, a part with words over pictures with its
 * voice (the editor starts its clip), and a silent part with its clip.
 */
async function startFirstPart(part: FirstPart, values: GenerateFormValues, sound: boolean, sharedLook: { look?: string }): Promise<FirstStart> {
  const says = part.says ?? "";
  const filmedSpeaking = part.spoken === true && says !== "";
  if (says !== "" && !filmedSpeaking) {
    const started = await startVoice({ text: says, key: part.voiceKey ?? crypto.randomUUID(), voice: values.voice });
    if (!started.ok) return started;
    return { ok: true, jobId: started.jobId, change: part.talk === true ? { state: "running", voiceJobId: started.jobId } : { state: "pending", voiceJobId: started.jobId } };
  }
  const started = await startScene({
    ...sharedLook,
    prompt: filmedSpeaking ? spokenPrompt(part.prompt, says) : part.prompt,
    seconds: part.seconds,
    key: part.key,
    aspectRatio: values.aspectRatio,
    sound: filmedSpeaking || sound,
    notifyEmail: false,
    ...(part.shots && !filmedSpeaking ? { shots: [...part.shots] } : {}),
    ...(part.imageMediaId ? { imageMediaId: part.imageMediaId } : values.firstFrameId !== "" ? { imageMediaId: values.firstFrameId } : {}),
    ...(part.personMediaId ? { personMediaId: part.personMediaId } : {}),
    ...(filmedSpeaking && part.personVoiceMediaId ? { voiceMediaId: part.personVoiceMediaId } : {}),
    ...(part.personMediaId && part.placeMediaIds ? { placeMediaIds: [...part.placeMediaIds] } : {}),
    ...(part.personMediaId && part.onScreen ? { onScreen: part.onScreen } : {}),
  });
  if (!started.ok) return started;
  return { ok: true, jobId: started.jobId, change: { state: "running", jobId: started.jobId } };
}

/** A long video's plan, made before anything is paid for so it can be read and changed. */
export interface LongDraft {
  /** The length of each AI part, in order. */
  readonly seconds: readonly number[];
  readonly parts: readonly DraftPart[];
}

/** Whether this video is planned part by part, so there is a plan to review. */
export function hasPlanToReview(values: GenerateFormValues): boolean {
  return mayTalk(values);
}

function aiSeconds(values: GenerateFormValues): number[] {
  return planShots(values.seconds, videoShots(values))
    .filter((slot) => !slot.footage)
    .map((slot) => slot.seconds);
}

/** Plans a long video without starting it. Null when the planner has no answer; the video can still be made, cut evenly. */
export async function draftLong(values: GenerateFormValues): Promise<LongDraft | null> {
  if (!hasPlanToReview(values)) return null;
  const seconds = aiSeconds(values);
  const planned = await planLong({ setting: longSetting(values), story: longStory(values), seconds });
  if (!planned) return null;
  return { seconds, parts: planned.map((part, index) => ({ ...part, seconds: seconds[index] ?? 0 })) };
}

/** Whether a reviewed plan still fits the video as the form now describes it. */
function fitsStill(draft: LongDraft | null | undefined, seconds: readonly number[]): draft is LongDraft {
  return draft != null && draft.seconds.length === seconds.length && draft.seconds.every((length, index) => length === seconds[index]);
}

/** The parts of a plan the person checked with its pictures: made exactly as shown. Null for a plan without them. */
function checkedParts(reviewed: LongDraft | null | undefined): readonly DraftPart[] | null {
  return reviewed && reviewed.parts.length > 0 && reviewed.parts.every((part) => part.mediaId !== undefined && part.mediaId !== "") ? reviewed.parts : null;
}

/** What the lip-sync is told about how the person talks over their own video. */
function tourDirection(values: GenerateFormValues): string {
  return [values.tone !== "" ? `Tone: ${values.tone}.` : "", "Talking to the camera while showing people around, warm and natural, like a real phone video."].filter((line) => line !== "").join(" ");
}

/**
 * Starts a tour: the person's own video plays whole, and the person talks
 * over all of it in a bubble. The video is watched first so the words follow
 * the rooms; if that or the plan is not ready in time, the script is shared
 * out evenly instead. Only the talking is made, so only it is paid for.
 */
async function startTour(values: GenerateFormValues, key: string, tour: Tour, script: string, checked?: readonly DraftPart[]): Promise<Started> {
  const story = longStory(values);
  if (story === "") return { ok: false, message: "Write what the person says first, then try again." };
  const layout = tourParts(tour);
  const talks = layout.filter((part) => part.over).map((part) => ({ overAt: part.overAt ?? 0, seconds: part.seconds }));
  const seconds = talks.map((talk) => talk.seconds);
  const seen = checked?.length === talks.length ? checked : null;
  const rooms = seen ? [] : roomsFor(await watchTour(tour), talks);
  const planned = seen ?? (await planLong({ setting: longSetting(values), story, seconds, tour: true, rooms: rooms.some((room) => room !== "") ? rooms : [] }));
  const spoken = [values.hook, values.dialogue, values.cta].map((part) => part.trim()).filter((part) => part !== "").join("\n");
  const shares = shareOut(spoken !== "" ? spoken : story, talks.length);
  const words = talks.map((talk, index) => (planned ? (planned[index]?.says ?? "") : fitWords(shares[index] ?? "", talk.seconds)).trim().slice(0, 400));
  const footage: LongPart[] = layout
    .filter((part) => !part.over)
    .map((part) => ({
      key: crypto.randomUUID(),
      prompt: "Your own footage",
      seconds: part.seconds,
      state: "completed" as const,
      mediaId: part.mediaId,
      sourceSeconds: part.sourceSeconds ?? part.seconds,
      ...(part.trimIn ? { trimIn: part.trimIn } : {}),
    }));
  const direction = tourDirection(values);
  const talking: LongPart[] = talks.flatMap((talk, index): LongPart[] =>
    words[index]
      ? [{ key: crypto.randomUUID(), prompt: direction, seconds: talk.seconds, state: "pending" as const, says: words[index], talk: true, voiceKey: crypto.randomUUID(), imageMediaId: tour.faceMediaId, over: true, overAt: talk.overAt }]
      : [],
  );
  const [opening, ...later] = talking;
  if (!opening) return { ok: false, message: "Write what the person says first, then try again." };
  const firstPart = { ...opening, key };
  const first = await startFirstPart(firstPart, values, false, {});
  if (!first.ok) return { ok: false, message: first.message, unsure: outcomeUnknown(first.code), code: first.code };
  return {
    ok: true,
    generation: {
      jobId: first.jobId,
      script,
      state: "running",
      generator: "long",
      aspectRatio: values.aspectRatio,
      sound: false,
      notifyEmail: values.notifyEmail,
      voice: values.voice,
      imageMediaId: tour.faceMediaId,
      parts: [...footage, { ...firstPart, ...first.change }, ...later],
    },
  };
}

export type Started =
  | { readonly ok: true; readonly generation: ProjectGeneration }
  | { readonly ok: false; readonly message: string; readonly unsure?: boolean; readonly code?: string };

/**
 * Starts the right kind of generation and describes it for the editor to follow.
 * The key names this purchase: the server charges once per key, so the caller keeps one per video.
 */
export async function startGeneration(values: GenerateFormValues, key: string, reviewed?: LongDraft | null): Promise<Started> {
  const started = await start(values, key, reviewed);
  return started.ok ? { ok: true, generation: { ...started.generation, startedAt: Date.now() } } : started;
}

async function start(values: GenerateFormValues, key: string, reviewed?: LongDraft | null): Promise<Started> {
  const direction = (videoKind(values) === "clip" ? buildPrompt(values) : avatarDirection(values)).slice(0, 2000);
  const script = scriptOf(values);

  switch (videoKind(values)) {
    case "conversation": {
      const result = await createConversation({ turns: values.turns, prompt: direction, idempotencyKey: key });
      if (result.status === "unconfigured") return { ok: false, message: "Conversations are not available right now." };
      if (result.status !== "ok") return { ok: false, message: result.message, unsure: outcomeUnknown(result.code), code: result.code };
      const [first] = result.jobs;
      if (!first) return { ok: false, message: "No turn could start. Try again." };
      const turns = result.jobs.map((job, index) => {
        const turn = values.turns[index];
        return { jobId: job.id, faceAssetId: turn?.faceAssetId ?? "", voiceAssetId: turn?.voiceAssetId ?? "", words: turn?.words ?? "", state: "running" as const };
      });
      return {
        ok: true,
        generation: { jobId: first.id, script, state: "running", generator: "conversation", direction, turns, ...(result.warning ? { message: result.warning } : {}) },
      };
    }
    case "talking": {
      const result = await createLiveAvatar({ faceAssetId: values.faceAssetId, voiceAssetId: values.voiceAssetId, script, prompt: direction, idempotencyKey: key, notifyEmail: values.notifyEmail });
      if (result.status === "unconfigured") return { ok: false, message: "Talking videos are not available right now." };
      if (result.status !== "ok") return { ok: false, message: result.message, unsure: outcomeUnknown(result.code), code: result.code };
      return {
        ok: true,
        generation: { jobId: result.job.id, script, state: "running", generator: "live-avatar", faceAssetId: values.faceAssetId, voiceAssetId: values.voiceAssetId, direction, notifyEmail: values.notifyEmail },
      };
    }
    case "clip": {
      const sound = clipSound(values);
      const shots = videoShots(values);
      const tour = tourOf(shots);
      const checked = checkedParts(reviewed);
      if (tour) return startTour(values, key, tour, script, checked ?? undefined);
      if (checked || splitsIntoParts(values.seconds, shots)) {
        const look = values.continuity.trim().slice(0, 300);
        const sharedLook = look !== "" ? { look } : {};
        const layout: readonly ShotPart[] = checked ? checked.map((part) => ({ seconds: part.seconds, mediaId: part.mediaId, footage: false })) : planShots(values.seconds, shots);
        const ownPictures = checked ? checked.length > 1 : shots.filter((shot) => shot.footageSeconds === undefined).length > 1;
        const seconds = layout.filter((slot) => !slot.footage).map((slot) => slot.seconds);
        const planned = fitsStill(reviewed, seconds) ? reviewed.parts : look !== "" ? await planLong({ setting: longSetting(values), story: longStory(values), seconds }) : null;
        const seen = checked && values.personMediaId !== "" ? checked.map((part) => ({ prompt: shotOf(part), onScreen: onScreenOf(part, values.personMediaId) })) : null;
        const plan: readonly (PlanPart & { says?: string; talk?: boolean; shots?: readonly { prompt: string; seconds: number }[] })[] = planned
          ? partsFromPlan(longSetting(values), planned, seconds, ownPictures)
          : planLongVideo({
              setting: longSetting(values),
              story: longStory(values),
              totalSeconds: values.seconds,
              pictures: ownPictures ? seconds.length : 1,
              parts: seconds,
            });
        const made = plan.map((part, index) => ({
          key: index === 0 ? key : crypto.randomUUID(),
          prompt: part.prompt,
          seconds: part.seconds,
          state: "pending" as const,
          ...wordsOf(part),
          ...(part.shots && !seen && (part.says ?? "").trim() === "" ? { shots: [...part.shots] } : {}),
          ...keptPerson(values),
          ...keptVoice(values, (part.says ?? "").trim() !== ""),
          ...seen?.[index],
        }));
        const aiSlots = layout.filter((slot) => !slot.footage);
        let nextMade = 0;
        const parts: LongPart[] = layout.flatMap((slot): LongPart[] => {
          if (slot.footage && slot.mediaId !== undefined) {
            return [
              {
                key: crypto.randomUUID(),
                prompt: "Your own footage",
                seconds: slot.seconds,
                state: "completed" as const,
                mediaId: slot.mediaId,
                sourceSeconds: slot.sourceSeconds ?? slot.seconds,
                ...(slot.trimIn ? { trimIn: slot.trimIn } : {}),
              },
            ];
          }
          const part = made[nextMade];
          const picture = aiSlots[nextMade]?.mediaId;
          nextMade += 1;
          return part ? [{ ...part, ...(picture !== undefined ? { imageMediaId: picture } : {}), ...roomPhotos(shots, picture, values.personMediaId) }] : [];
        });
                const firstPart = parts.find((part) => part.state === "pending");
        if (!firstPart) return { ok: false, message: "That video could not be planned. Try again." };
        // The first part starts now, which checks the credits and the server before anything is saved; the editor starts the rest as slots free up.
        const first = await startFirstPart(firstPart, values, sound, sharedLook);
        if (!first.ok) return { ok: false, message: first.message, unsure: outcomeUnknown(first.code), code: first.code };
        return {
          ok: true,
          generation: {
            jobId: first.jobId,
            script,
            state: "running",
            generator: "long",
            ...sharedLook,
            aspectRatio: values.aspectRatio,
            sound,
            notifyEmail: values.notifyEmail,
            ...(planned ? { voice: values.voice } : {}),
            ...(values.firstFrameId !== "" ? { imageMediaId: values.firstFrameId } : {}),
            parts: parts.map((part) => (part.key === firstPart.key ? { ...part, ...first.change } : part)),
          },
        };
      }
      const image = values.firstFrameId !== "" ? { imageMediaId: values.firstFrameId } : {};
      const planned = usableShots(values);
      const briefs = planned ? shotBriefs(values, planned) : null;
      const cuts = briefs ? { shots: briefs } : {};
      const result = await startScene({ prompt: script, seconds: values.seconds, key, aspectRatio: values.aspectRatio, sound, notifyEmail: values.notifyEmail, ...image, ...keptPerson(values), ...spokenVoice(values, sound), ...cuts });
      if (!result.ok) return { ok: false, message: result.message, unsure: outcomeUnknown(result.code), code: result.code };
      return {
        ok: true,
        generation: { jobId: result.jobId, script, state: "running", generator: "kie", seconds: values.seconds, aspectRatio: values.aspectRatio, sound, notifyEmail: values.notifyEmail, ...image },
      };
    }
  }
}
