import { z } from "zod";

import { standardType } from "../../lib/file-type.ts";

export const ASSET_KINDS = ["face", "voice", "product", "environment", "music", "other"] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

export const libraryAssetSchema = z.object({
  id: z.string(),
  kind: z.enum(ASSET_KINDS),
  label: z.string(),
  media_id: z.string(),
  consent_at: z.string().nullable(),
  created_at: z.string(),
  file_kind: z.string(),
  url: z.string(),
  /** The group the asset is filed in. Missing from a server without groups yet. */
  group_id: z.string().nullable().optional(),
});
export type LibraryAsset = z.infer<typeof libraryAssetSchema>;

/** A saved link to a video whose camera and movement are followed. */
const referenceSchema = z.object({ url: z.string(), key: z.string(), media_id: z.string().optional() });
export type SavedReference = z.infer<typeof referenceSchema>;

/** A named set of assets, such as one person or one product. */
export const libraryGroupSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** "person" is the face and voice saved at setup. Every asset shares it. */
  kind: z.string().default(""),
  /** What the person noted about it. The script reads it. */
  about: z.string().default(""),
  /** Whether it speaks in the voice saved at setup when it has none of its own. */
  shared_voice: z.boolean().default(true),
  /** The one on the "person" group is shared by every asset without its own. */
  reference: referenceSchema.nullable().default(null),
  /** Whether it follows the shared reference when it has none of its own. */
  shared_reference: z.boolean().default(true),
  created_at: z.string(),
});
export type LibraryGroup = z.infer<typeof libraryGroupSchema>;

export const MAX_GROUP_NAME = 40;
export const MAX_GROUP_NOTES = 500;

interface KindMeta {
  readonly plural: string;
  readonly singular: string;
  /** What the file picker offers; the server checks the file again. */
  readonly accept: string;
  readonly formats: string;
  readonly example: string;
  readonly hint: string;
}

export const KIND_META: Readonly<Record<AssetKind, KindMeta>> = {
  face: {
    plural: "Faces",
    singular: "face",
    accept: "image/jpeg,image/png,video/mp4,video/quicktime,video/webm",
    formats: "JPG or PNG, or a video to pick a frame from",
    example: "Ada, front, smiling",
    hint: "A clear, front-facing photo of one person, wearing what you want them to wear in your videos.",
  },
  voice: {
    plural: "Voices",
    singular: "voice",
    accept: "audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a,audio/ogg,audio/webm,.mp3,.wav,.m4a,.ogg,video/mp4,video/quicktime,video/webm",
    formats: "MP3, WAV, M4A or OGG, or a video of them talking",
    example: "Ada, warm narration",
    hint: "A clean recording of one person speaking, 30 seconds or more.",
  },
  product: {
    plural: "Products",
    singular: "product",
    accept: "image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm",
    formats: "JPG, PNG, WebP, MP4, MOV or WebM",
    example: "Glow serum, 50ml bottle",
    hint: "The product on its own, well lit.",
  },
  environment: {
    plural: "Environments",
    singular: "environment",
    accept: "image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm",
    formats: "JPG, PNG, WebP, MP4, MOV or WebM",
    example: "Kitchen, morning light",
    hint: "The place the video is set in.",
  },
  music: {
    plural: "Music",
    singular: "track",
    accept: "audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a,audio/ogg,.mp3,.wav,.m4a,.ogg",
    formats: "MP3, WAV, M4A or OGG",
    example: "Upbeat intro, 30s loop",
    hint: "Background music you have the rights to use.",
  },
  other: {
    plural: "Others",
    singular: "asset",
    accept: "image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm,audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a,audio/ogg,audio/webm,.mp3,.wav,.m4a,.ogg",
    formats: "JPG, PNG, WebP · MP4, MOV, WebM · MP3, WAV, M4A, OGG",
    example: "Logo, white on transparent",
    hint: "Logos, b-roll, sound effects, anything else.",
  },
};

/** Faces and voices capture a real person, so they need consent before use. */
export const needsConsent = (kind: AssetKind): boolean => kind === "face" || kind === "voice";

// The lip-sync model reads only these, so faces and voices are held to them
// before upload; the server checks again.
const LIP_SYNC_TYPES: Partial<Record<AssetKind, readonly string[]>> = {
  face: ["image/jpeg", "image/png"],
  voice: ["audio/mpeg", "audio/wav", "audio/mp4", "audio/ogg"],
};

// Every type the server's media package accepts. Keeps the client and server in
// sync so a user is told before uploading, not after.
const SERVER_ACCEPTED_TYPES: readonly string[] = [
  "image/jpeg", "image/png", "image/webp",
  "video/mp4", "video/quicktime", "video/webm",
  "audio/mpeg", "audio/mp4", "audio/wav", "audio/webm", "audio/ogg",
];

/** Why a file cannot be saved as this kind, or null when it can. */
export function fileProblem(kind: AssetKind, file: File): string | null {
  const type = standardType(file.type, file.name);

  // Faces and voices have tighter lip-sync constraints.
  const lipSyncAllowed = LIP_SYNC_TYPES[kind];
  if (lipSyncAllowed) {
    if (!lipSyncAllowed.includes(type)) {
      return `A ${KIND_META[kind].singular} must be ${KIND_META[kind].formats}, so it lip-syncs correctly. This file is ${file.type || "an unknown type"}.`;
    }
    return null;
  }

  // All other kinds must still be a type the server accepts.
  if (!SERVER_ACCEPTED_TYPES.includes(type)) {
    return `That file type is not supported; use a JPEG, PNG or WebP picture, an MP4, MOV or WebM video, or MP3, M4A, WAV, WebM or OGG audio. This file is ${file.type || "an unknown type"}.`;
  }
  return null;
}

/**
 * What happens to a file someone picks: saved as it is, a frame taken from a
 * face video, or the sound taken from a voice video or a recording the
 * lip-sync cannot read. Anything else is refused with the reason.
 */
export type FilePlan = { readonly use: "as-is" } | { readonly use: "frame" } | { readonly use: "sound" } | { readonly use: "refused"; readonly message: string };

export function planFile(kind: AssetKind, file: File): FilePlan {
  const type = standardType(file.type, file.name);
  const video = type.startsWith("video/");
  if (kind === "face" && video) return { use: "frame" };
  if (kind === "voice" && (video || (type.startsWith("audio/") && !LIP_SYNC_TYPES.voice?.includes(type)))) return { use: "sound" };
  const problem = fileProblem(kind, file);
  return problem ? { use: "refused", message: problem } : { use: "as-is" };
}
