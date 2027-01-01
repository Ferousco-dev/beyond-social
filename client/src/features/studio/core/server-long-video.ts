import { z } from "zod";

import { type LongPart, type ProjectGeneration } from "./types.ts";

/** What the server says about a long video it is making: progress and the files that are in. */
export const serverLongVideoSchema = z.object({
  id: z.string().uuid(),
  state: z.enum(["running", "paused", "completed", "failed"]),
  progress: z.number().int().min(0).max(100),
  message: z.string().max(300).optional(),
  /** A part failed while the rest is still being made. */
  trouble: z.string().max(300).optional(),
  parts: z
    .array(
      z.object({
        state: z.enum(["pending", "running", "completed", "failed"]),
        seconds: z.number().int().min(3).max(15),
        /** The upload the part was refused for. */
        fault: z.enum(["voice", "photo"]).optional().catch(undefined),
        media_id: z.string().uuid().optional(),
        voice_media_id: z.string().uuid().optional(),
      voice: z.enum(["cloning", "done"]).optional().catch(undefined),
        in_take: z.boolean().optional(),
      }),
    )
    .max(24),
});
export type ServerLongVideo = z.infer<typeof serverLongVideoSchema>;

/**
 * The request that hands a long video to the server. Each part keeps its key,
 * so the part the browser already started is picked up, not paid for again.
 * A failed part gets fresh keys so the server makes it anew.
 */
export function handoverBody(projectId: string, generation: ProjectGeneration, newKey: () => string) {
  const parts = (generation.parts ?? []).map((part: LongPart) => {
    const failed = part.state === "failed";
    return {
      key: failed ? newKey() : part.key,
      ...(part.spoken !== true && (part.voiceKey || (failed && part.says)) ? { voice_key: failed ? newKey() : part.voiceKey } : {}),
      prompt: part.prompt,
      seconds: part.seconds,
      ...(part.says ? { says: part.says, talk: part.talk === true, ...(part.spoken === true ? { spoken: true } : {}) } : {}),
      ...(part.shots ? { shots: part.shots } : {}),
      ...(part.imageMediaId ? { image_media_id: part.imageMediaId } : {}),
      ...(part.personMediaId ? { person_media_id: part.personMediaId } : {}),
      ...(part.personMediaId && part.personVoiceMediaId && part.spoken === true ? { person_voice_media_id: part.personVoiceMediaId } : {}),
      ...(part.personMediaId && part.placeMediaIds && part.placeMediaIds.length > 0 ? { place_media_ids: part.placeMediaIds } : {}),
      ...(part.personMediaId && part.onScreen ? { on_screen: part.onScreen } : {}),
      ...(part.personMediaId && part.filmedBy ? { filmed_by: part.filmedBy } : {}),
      ...(part.language ? { language: part.language } : {}),
      ...(part.personMediaId && part.camera ? { camera: part.camera } : {}),
      ...(part.personMediaId && part.manner ? { manner: part.manner } : {}),
      ...(part.referenceMediaId ? { reference_media_id: part.referenceMediaId, reference_start: part.referenceStart ?? 0 } : {}),
      ...(!failed && part.mediaId ? { media_id: part.mediaId } : {}),
      ...(!failed && part.voiceMediaId ? { voice_media_id: part.voiceMediaId } : {}),
      ...(part.inTake ? { in_take: true } : {}),
      ...(part.sourceSeconds ? { source_seconds: part.sourceSeconds, trim_in: part.trimIn ?? 0 } : {}),
    };
  });
  return {
    project_id: projectId,
    aspect_ratio: generation.aspectRatio ?? "9:16",
    sound: generation.sound ?? false,
    notify_email: generation.notifyEmail ?? true,
    ...(generation.look ? { look: generation.look } : {}),
    ...(generation.voice ? { voice: generation.voice } : {}),
    ...(generation.imageMediaId ? { image_media_id: generation.imageMediaId } : {}),
    parts,
  };
}

/**
 * Folds the server's progress into the stored parts, in order, so the arrived
 * clips can be placed. A part the server is still making stays as it was here.
 */
export function mergeServerParts(parts: readonly LongPart[], server: ServerLongVideo): LongPart[] {
  return parts.map((part, index) => {
    const made = server.parts[index];
    if (!made?.media_id) return part;
    return {
      ...part,
      mediaId: made.media_id,
      seconds: made.seconds,
      state: made.state === "completed" ? "completed" : part.state,
      ...(made.voice_media_id ? { voiceMediaId: made.voice_media_id } : {}),
      ...(made.in_take ? { inTake: true } : {}),
      message: undefined,
    };
  });
}

/** Whether a stored part list changed, so an unchanged poll saves nothing. */
export function partsChanged(before: readonly LongPart[], after: readonly LongPart[]): boolean {
  return before.some((part, index) => {
    const next = after[index];
    return next === undefined || part.mediaId !== next.mediaId || part.voiceMediaId !== next.voiceMediaId || part.seconds !== next.seconds || part.state !== next.state;
  });
}
