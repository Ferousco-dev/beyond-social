import { confirmAttachment, requestAttachmentUpload } from "@/features/conversation/media-actions";
import { standardType, withStandardType } from "@/lib/file-type";
import { browserSupabase } from "@/lib/supabase/on-demand";
import { withTimeout } from "@/lib/with-timeout";

/**
 * Uploads one file into user storage and returns its media id. Upload-only:
 * nothing is recorded on this device, everything lands in the user's bucket.
 */
export async function uploadGroupFile(
  file: File,
): Promise<{ readonly status: "ok"; readonly mediaId: string } | { readonly status: "error"; readonly message: string }> {
  try {
    return await withTimeout(send(file), UPLOAD_LIMIT_MS);
  } catch {
    return { status: "error", message: "The upload did not finish. Check your connection and try again." };
  }
}

/** A 25 MB file on a slow phone connection still fits; a dead one stops spinning. */
const UPLOAD_LIMIT_MS = 3 * 60 * 1000;

async function send(
  file: File,
): Promise<{ readonly status: "ok"; readonly mediaId: string } | { readonly status: "error"; readonly message: string }> {
  const type = standardType(file.type, file.name);
  const slot = await requestAttachmentUpload({ name: file.name, mimeType: type, size: file.size });
  if (slot.status !== "ok") return { status: "error", message: slot.message };
  const supabase = await browserSupabase();
  const { error } = await supabase.storage
    .from("user-media")
    .uploadToSignedUrl(slot.path, slot.token, withStandardType(file), { contentType: type });
  if (error) return { status: "error", message: "The upload did not finish. Check your connection and try again." };
  const confirmed = await confirmAttachment(slot.id);
  if (confirmed.status !== "ok") return { status: "error", message: confirmed.message };
  return { status: "ok", mediaId: slot.id };
}
