import { createClient } from "@/lib/supabase/client";

import { finishPhoneRecording, phoneUploadSlot } from "./actions";

/** Sends a phone recording to its owner's storage, then files it as their voice. */
export async function sendPhoneRecording(
  secret: string,
  file: File,
): Promise<{ readonly status: "ok"; readonly label: string } | { readonly status: "error"; readonly message: string }> {
  const slot = await phoneUploadSlot(secret, file.size);
  if (slot.status !== "ok") return slot;
  const { error } = await createClient().storage.from("user-media").uploadToSignedUrl(slot.path, slot.token, file, { contentType: "audio/wav" });
  if (error) return { status: "error", message: "The upload did not finish. Check your connection and try again." };
  return finishPhoneRecording(secret, slot.id);
}
