import { createConversation, createLiveAvatar, quoteLiveAvatar } from "@/features/live-avatar-flow/actions";
import { startScene } from "@/features/studio/assist-actions";
import type { ProjectGeneration } from "@/features/studio/core/types";

import { outcomeUnknown } from "./attempt";
import { avatarDirection, buildAvatarScript, buildPrompt } from "./brief";
import { planLongVideo } from "./long-video";
import { shotBriefs, usableShots } from "./shot-plan";
import { hasSound, isLong, wordCount } from "./pacing";
import { cachedLongQuote, cachedSceneQuote } from "./scene-quotes";
import { voiceoverFit, voiceoverMatches, voiceoverOf, type Voiceover } from "./storyboard";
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

/**
 * The voiceover read over a long video, when there is one made from the words the
 * storyboard says now and it is not longer than the video (it would be cut off).
 */
export function narration(values: GenerateFormValues): Voiceover | null {
  const { storyboard, voiceover } = values;
  if (!isLong(values.seconds) || !storyboard || !voiceover || !voiceoverMatches(storyboard, voiceover)) return null;
  return voiceoverFit(voiceover.seconds, values.seconds, wordCount(voiceoverOf(storyboard))).kind === "long" ? null : voiceover;
}

/** Whether the clips are made with sound. With a voiceover they are silent, so the voice cannot change between parts. */
export function clipSound(values: GenerateFormValues): boolean {
  return hasSound(values) && narration(values) === null;
}

/** The credit cost: one clip, one talking video, or one talking video per turn. */
export async function quoteGeneration(values: GenerateFormValues): Promise<number | null> {
  switch (videoKind(values)) {
    case "conversation":
      return quoteLiveAvatar({ voiceAssetIds: values.turns.map((turn) => turn.voiceAssetId) });
    case "talking":
      return quoteLiveAvatar({ voiceAssetIds: [values.voiceAssetId] });
    case "clip":
      return isLong(values.seconds) ? cachedLongQuote(values.seconds, clipSound(values)) : cachedSceneQuote(values.seconds, clipSound(values));
  }
}

/** What every part of a long video shares: the look, the place and the people, not the story. */
export function longSetting(values: GenerateFormValues): string {
  return [
    values.objective !== "" ? `Objective: ${values.objective}` : "",
    values.visualStyle,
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

export type Started =
  | { readonly ok: true; readonly generation: ProjectGeneration }
  | { readonly ok: false; readonly message: string; readonly unsure?: boolean };

/**
 * Starts the right kind of generation and describes it for the editor to follow.
 * The key names this purchase: the server charges once per key, so the caller keeps one per video.
 */
export async function startGeneration(values: GenerateFormValues, key: string): Promise<Started> {
  const direction = (videoKind(values) === "clip" ? buildPrompt(values) : avatarDirection(values)).slice(0, 2000);
  const script = scriptOf(values);

  switch (videoKind(values)) {
    case "conversation": {
      const result = await createConversation({ turns: values.turns, prompt: direction, idempotencyKey: key });
      if (result.status === "unconfigured") return { ok: false, message: "Conversations are not available right now." };
      if (result.status !== "ok") return { ok: false, message: result.message, unsure: outcomeUnknown(result.code) };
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
      const result = await createLiveAvatar({ faceAssetId: values.faceAssetId, voiceAssetId: values.voiceAssetId, script, prompt: direction, idempotencyKey: key });
      if (result.status === "unconfigured") return { ok: false, message: "Talking videos are not available right now." };
      if (result.status !== "ok") return { ok: false, message: result.message, unsure: outcomeUnknown(result.code) };
      return {
        ok: true,
        generation: { jobId: result.job.id, script, state: "running", generator: "live-avatar", faceAssetId: values.faceAssetId, voiceAssetId: values.voiceAssetId, direction },
      };
    }
    case "clip": {
      const sound = clipSound(values);
      const voice = narration(values);
      if (isLong(values.seconds)) {
        // A long video is split into clips from its script automatically; nobody has to plan the shots.
        const plan = planLongVideo({ setting: longSetting(values), story: longStory(values), totalSeconds: values.seconds });
        const keys = plan.map((_, index) => (index === 0 ? key : crypto.randomUUID()));
        const firstPart = plan[0];
        const firstKey = keys[0];
        if (!firstPart || !firstKey) return { ok: false, message: "That video could not be planned. Try again." };
        const look = values.continuity.trim().slice(0, 300);
        const sharedLook = look !== "" ? { look } : {};
        // The first clip starts now, which checks the credits and the server before anything is saved; the editor starts the rest as slots free up.
        const first = await startScene({
          ...sharedLook,
          prompt: firstPart.prompt,
          seconds: firstPart.seconds,
          key: firstKey,
          aspectRatio: values.aspectRatio,
          sound,
          notifyEmail: false,
          ...(values.firstFrameId !== "" ? { imageMediaId: values.firstFrameId } : {}),
        });
        if (!first.ok) return { ok: false, message: first.message, unsure: outcomeUnknown(first.code) };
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
            ...(voice ? { voiceoverMediaId: voice.mediaId, voiceoverSeconds: voice.seconds } : {}),
            ...(values.firstFrameId !== "" ? { imageMediaId: values.firstFrameId } : {}),
            parts: plan.map((part, index) => ({
              key: keys[index] ?? crypto.randomUUID(),
              prompt: part.prompt,
              seconds: part.seconds,
              state: index === 0 ? ("running" as const) : ("pending" as const),
              ...(index === 0 ? { jobId: first.jobId } : {}),
            })),
          },
        };
      }
      const image = values.firstFrameId !== "" ? { imageMediaId: values.firstFrameId } : {};
      const planned = usableShots(values);
      const briefs = planned ? shotBriefs(values, planned) : null;
      const cuts = briefs ? { shots: briefs } : {};
      const result = await startScene({ prompt: script, seconds: values.seconds, key, aspectRatio: values.aspectRatio, sound, notifyEmail: values.notifyEmail, ...image, ...cuts });
      if (!result.ok) return { ok: false, message: result.message, unsure: outcomeUnknown(result.code) };
      return {
        ok: true,
        generation: { jobId: result.jobId, script, state: "running", generator: "kie", seconds: values.seconds, aspectRatio: values.aspectRatio, sound, notifyEmail: values.notifyEmail, ...image },
      };
    }
  }
}
