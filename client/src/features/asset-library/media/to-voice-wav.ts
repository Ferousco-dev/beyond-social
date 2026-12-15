import { encodeWav } from "@/features/studio/core/speech";

import { mixToMono, VOICE_RATE, voiceLengthProblem, wavName } from "./voice-audio";

export type VoiceFile = { readonly ok: true; readonly file: File; readonly seconds: number } | { readonly ok: false; readonly message: string };

/**
 * Turns any recording, or the sound of a video, into a one-channel WAV file
 * that the lip-sync model accepts. All in the browser; nothing is uploaded here.
 */
export async function toVoiceWav(source: Blob, name: string): Promise<VoiceFile> {
  let decoded: AudioBuffer;
  try {
    decoded = await new OfflineAudioContext(1, 1, VOICE_RATE).decodeAudioData(await source.arrayBuffer());
  } catch {
    return { ok: false, message: "The sound in that file could not be read. Try an MP4 video or an MP3, M4A or WAV file." };
  }
  const problem = voiceLengthProblem(decoded.duration);
  if (problem) return { ok: false, message: problem };
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, index) => decoded.getChannelData(index));
  const bytes = encodeWav(mixToMono(channels), VOICE_RATE);
  return { ok: true, file: new File([bytes], wavName(name), { type: "audio/wav" }), seconds: decoded.duration };
}
