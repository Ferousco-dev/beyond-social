import type { IdeaAttachment } from "../generate-form/attachments.ts";

/** What New Video hands to the page that makes the video, through this tab's storage. */
export const OWN_IDEA_KEY = "bs:own-idea";
export const AVATAR_PACK_KEY = "bs:avatar-pack";
export const QUICK_KEY = "bs:quick-start";

export interface OwnIdea {
  title?: string;
  objective: string;
  /** The length picked in the box. Absent means the AI picks one. */
  seconds?: number;
  attachments?: IdeaAttachment[];
  /** A video whose style and camera are copied. */
  reference?: { readonly url: string; readonly key: string; readonly mediaId?: string };
}

/** The person picked for a video, which the AI fill leaves as they are. */
export interface ChosenPerson {
  face: string;
  voice?: string;
  /** Their name, so the script is written for this person. */
  name: string;
  /** The places picked with them. */
  places?: readonly string[];
  /** The shape picked in the box. */
  ratio?: "9:16" | "16:9" | "1:1";
}
