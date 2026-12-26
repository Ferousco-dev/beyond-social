import { browserSupabase } from "@/lib/supabase/on-demand";

import { blogPictureSlot } from "./admin-actions";

export const PICTURE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;
const MAX_PICTURE_BYTES = 8 * 1024 * 1024;

export type PictureResult = { readonly ok: true; readonly src: string } | { readonly ok: false; readonly message: string };

/** Uploads one picture for a post straight to storage and returns its address on the blog. */
export async function uploadBlogPicture(file: File): Promise<PictureResult> {
  if (!(PICTURE_TYPES as readonly string[]).includes(file.type)) return { ok: false, message: "Use a PNG, JPG, WebP or GIF picture." };
  if (file.size > MAX_PICTURE_BYTES) return { ok: false, message: "That picture is over 8 MB. Pick a smaller one." };
  const slot = await blogPictureSlot(file.type, file.size);
  if (slot.status !== "ok") return { ok: false, message: slot.message };
  const error = await browserSupabase()
    .then((supabase) => supabase.storage.from(slot.bucket).uploadToSignedUrl(slot.path, slot.token, file, { contentType: file.type }))
    .then((sent) => sent.error, () => true);
  if (error) return { ok: false, message: "The upload did not finish. Check your connection and try again." };
  return { ok: true, src: slot.src };
}
