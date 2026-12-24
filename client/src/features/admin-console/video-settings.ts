/**
 * The models an admin can choose for new videos. Kept apart from the save
 * actions, because a server actions file may only export async functions.
 */
export const VIDEO_ENGINES = ["", "kling-4.0", "seedance-2.5", "seedance-2.0", "seedance-2.0-fast", "seedance-2.0-mini", "happywan", "auto"] as const;
export const AUTO_ENGINES = ["kling-3.0", "kling-4.0", "seedance-2.5", "seedance-2.0", "seedance-2.0-fast", "seedance-2.0-mini", "happywan"] as const;
export type VideoEngine = (typeof VIDEO_ENGINES)[number];
export type AutoEngine = (typeof AUTO_ENGINES)[number];

export interface VideoSettings {
  readonly engine: VideoEngine;
  readonly autoEngines: readonly AutoEngine[];
  readonly heroPhotos: boolean;
  readonly lipSync: "" | "omnihuman-1-5" | "omnihuman-2-0";
  readonly voiceModel: "" | "v4";
}
