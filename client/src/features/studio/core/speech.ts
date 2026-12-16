import { MUSIC_TRACK_ID } from "./music.ts";
import { type Item, type Project } from "./types.ts";

type Media = Extract<Item, { kind: "video" | "audio" }>;

/** Speech is listened to at 16 kHz, one channel: clear enough for words, small enough to upload. */
export const SPEECH_RATE = 16_000;

/** The server listens to at most 18 MB at once; 16-bit samples at 16 kHz fill that in about 9.8 minutes. */
const MAX_SPEECH_BYTES = 18 * 1024 * 1024;
const WAV_HEADER_BYTES = 44;
export const MAX_SPEECH_SECONDS = Math.floor((MAX_SPEECH_BYTES - WAV_HEADER_BYTES) / (SPEECH_RATE * 2));

/** The project with its music track left out, so the captions hear only speech and sounds. */
export function withoutMusic(project: Project): Project {
  return { ...project, tracks: project.tracks.filter((track) => track.id !== MUSIC_TRACK_ID) };
}

/** Whether anything left after the music could carry speech: a clip or sound that is not muted. */
export function hasSound(project: Project): boolean {
  return withoutMusic(project).tracks.some((track) => track.items.some((item) => (item.kind === "video" || item.kind === "audio") && item.volume > 0));
}

/** A clip spanning the whole timeline, so words timed from the start of the mix land where they are heard. */
export function wholeTimeline(seconds: number): Media {
  return { id: "whole-timeline", kind: "audio", src: "mix", start: 0, duration: seconds, trimIn: 0, sourceDuration: seconds, volume: 1 };
}

/** A mono 16-bit WAV file of the samples, which every listener can read. */
export function encodeWav(samples: Float32Array, rate: number = SPEECH_RATE): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(WAV_HEADER_BYTES + samples.length * 2));
  const view = new DataView(bytes.buffer);
  const text = (offset: number, value: string): void => {
    for (let index = 0; index < value.length; index += 1) view.setUint8(offset + index, value.charCodeAt(index));
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, index) => {
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(WAV_HEADER_BYTES + index * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  });
  return bytes;
}
