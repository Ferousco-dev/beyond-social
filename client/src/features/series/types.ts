import { z } from "zod";

/** Videos made as episodes that share one cast and carry on one story. */
export const seriesSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  look: z.string(),
  aspect_ratio: z.string(),
  episodes: z.number().int().min(0),
  latest: z.string().optional(),
});
export type Series = z.infer<typeof seriesSchema>;

export const MAX_SERIES_NAME = 60;
export const MAX_EPISODE_NOTE = 400;
