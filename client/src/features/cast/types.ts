import { z } from "zod";

/** A person or place a video was drawn with, saved so later videos show the same one. */
export const castMemberSchema = z.object({
  id: z.string(),
  name: z.string(),
  look: z.string(),
  aspect_ratio: z.string(),
  drawn_at: z.string(),
  scene_url: z.string(),
  portrait_url: z.string(),
});
export type CastMember = z.infer<typeof castMemberSchema>;

export const MAX_CAST_NAME = 40;
