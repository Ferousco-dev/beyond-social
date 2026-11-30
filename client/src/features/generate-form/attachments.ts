/** A picture or video the person attached to their idea, already uploaded. */
export interface IdeaAttachment {
  readonly mediaId: string;
  readonly kind: "image" | "video";
  readonly name: string;
  readonly bytes: number;
}

/** The most files one idea carries (server/internal/autofill MaxAttachments). */
export const MAX_ATTACHMENTS = 3;
/** What the files may add up to, since our AI reads them in one go (server/internal/autofill MaxAttachmentBytes). */
export const MAX_ATTACHMENT_BYTES = 18 * 1024 * 1024;

/** Picture or video, from the file's type; null for anything else. */
export function attachmentKind(type: string): IdeaAttachment["kind"] | null {
  if (type.startsWith("image/")) return "image";
  if (type.startsWith("video/")) return "video";
  return null;
}

const megabytes = (bytes: number): string => `${Math.round(bytes / (1024 * 1024))} MB`;

/**
 * Why this file cannot be added next to the ones already there, in words the
 * person can act on, or null when it can. `pending` is what is still uploading.
 */
export function attachmentProblem(file: { readonly type: string; readonly size: number }, attached: readonly { readonly bytes: number }[]): string | null {
  if (attachmentKind(file.type) === null) return "Add a photo or a video.";
  if (attached.length >= MAX_ATTACHMENTS) return `You can add up to ${MAX_ATTACHMENTS} files.`;
  const used = attached.reduce((sum, item) => sum + item.bytes, 0);
  if (used + file.size > MAX_ATTACHMENT_BYTES) {
    const left = MAX_ATTACHMENT_BYTES - used;
    return used === 0 ? `That file is too big. Use one under ${megabytes(MAX_ATTACHMENT_BYTES)}.` : `That file is too big. You have ${megabytes(Math.max(0, left))} left for files.`;
  }
  return null;
}

/** The ids sent to our AI, in the order the person added them. */
export const attachmentIds = (attachments: readonly IdeaAttachment[]): string[] => attachments.map((item) => item.mediaId);

/** Part of the script cache key, so a different set of files writes a new script. */
export const attachmentKey = (attachments: readonly IdeaAttachment[]): string => (attachments.length === 0 ? "" : `Files: ${attachmentIds(attachments).join(",")}`);
