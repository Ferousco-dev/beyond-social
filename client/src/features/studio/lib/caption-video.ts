import { uploadGroupFile } from "@/features/asset-groups/upload";
import { resolveMediaUrls, transcribeVideo } from "@/lib/parallel-calls/calls";

import { captionLook, captionMoment, captionsFromWords } from "../core/captions.ts";
import { projectDuration } from "../core/find.ts";
import { replaceCaptions } from "../core/ops.ts";
import { hasSound, MAX_SPEECH_SECONDS, wholeTimeline } from "../core/speech.ts";
import { type Project } from "../core/types.ts";
import { markSpeakers } from "../core/voices.ts";
import { useStudio } from "../store/editor-store";
import { makeId } from "./format";

/** Where captioning is: working with what it is doing, or how it ended. Shown in the panel until the next try. */
export type CaptionStep = { readonly kind: "idle" } | { readonly kind: "busy"; readonly label: string } | { readonly kind: "done" | "failed"; readonly message: string };

/** Listens to the whole video at once, music left out, and lays the captions over it. */
export async function captionWholeVideo(project: Project, show: (step: CaptionStep) => void, wanted: () => boolean = () => true): Promise<CaptionStep> {
  if (!hasSound(project)) return { kind: "failed", message: "Nothing on the timeline has sound yet. Add a clip with speech or a voice first." };
  const seconds = projectDuration(project);
  if (seconds > MAX_SPEECH_SECONDS) return { kind: "failed", message: `Captions work on videos up to ${Math.floor(MAX_SPEECH_SECONDS / 60)} minutes.` };
  show({ kind: "busy", label: "Getting the sound ready" });
  const { mixSpeech } = await import("./export");
  const { wav, warnings } = await mixSpeech(project, useStudio.getState().mediaUrls);
  if (!wav) return { kind: "failed", message: warnings[0] ?? "Nothing on the timeline has sound yet. Add a clip with speech or a voice first." };
  show({ kind: "busy", label: "Listening" });
  const uploaded = await uploadGroupFile(new File([wav], "captions.wav", { type: "audio/wav" }));
  if (uploaded.status !== "ok") return { kind: "failed", message: uploaded.message };
  const url = (await resolveMediaUrls([uploaded.mediaId]))[uploaded.mediaId]?.url ?? "";
  if (!url.startsWith("https://")) return { kind: "failed", message: "The sound could not be read back. Try again." };
  const result = await transcribeVideo(url);
  if (!result.ok) return { kind: "failed", message: result.message };
  if (!wanted()) return { kind: "idle" };
  const captions = captionsFromWords(result.words, wholeTimeline(seconds), makeId, captionLook(useStudio.getState().history.present));
  if (captions.length === 0) return { kind: "failed", message: "No speech was heard in this video." };
  const error = useStudio.getState().edit((p) => {
    const replaced = replaceCaptions(p, 0, seconds, captions);
    return replaced.ok ? { ok: true, value: markSpeakers(replaced.value, result.words) } : replaced;
  });
  if (error) return { kind: "failed", message: error };
  const store = useStudio.getState();
  const moment = captionMoment(store.history.present, store.currentTime);
  if (moment !== null && !store.playing) store.seek(moment);
  return { kind: "done", message: `Added ${captions.length} ${captions.length === 1 ? "caption" : "captions"}. Play the video to check them.` };
}
