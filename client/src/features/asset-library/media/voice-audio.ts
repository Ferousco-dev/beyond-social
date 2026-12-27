/** Voices are saved at CD rate, one channel: clear for lip-sync and small enough to upload. */
export const VOICE_RATE = 44_100;

/** The server keeps sound files up to 25 MB; 16-bit samples at 44.1 kHz fill that in about 4.7 minutes. */
export const MAX_VOICE_SECONDS = 4 * 60;

/** The voice hint asks for this much speech; shorter still saves, with a note. */
export const GOOD_VOICE_SECONDS = 30;

/** A voice that will be cloned needs the whole passage: about a minute of speech. */
export const LONG_VOICE_SECONDS = 60;

/**
 * The one line under the recorder. `seconds` is null before anything is
 * recorded. A long voice is asked for up front; a short one only gets a note
 * once the recording turns out brief. Nothing here stops a save.
 */
export function voiceNote(seconds: number | null, long: boolean): string | null {
  if (long) {
    if (seconds === null) return "Read all of it in one go, in a quiet, closed room. It takes about a minute.";
    return seconds < LONG_VOICE_SECONDS ? "That was short. Read the whole passage, in a quiet, closed room, to sound like you." : null;
  }
  return seconds !== null && seconds < GOOD_VOICE_SECONDS ? `${GOOD_VOICE_SECONDS} seconds or more sounds more like you.` : null;
}

/** All channels averaged into one, so a stereo phone recording is not twice as loud on one side. */
export function mixToMono(channels: readonly Float32Array[]): Float32Array {
  const first = channels[0];
  if (!first) return new Float32Array(0);
  if (channels.length === 1) return first;
  const mono = new Float32Array(first.length);
  for (const channel of channels) for (let index = 0; index < mono.length; index += 1) mono[index] = (mono[index] ?? 0) + (channel[index] ?? 0) / channels.length;
  return mono;
}

/** Why a voice of this length cannot be kept, or null when it can. */
export function voiceLengthProblem(seconds: number): string | null {
  if (seconds < 1) return "That recording is empty. Check your microphone and try again.";
  if (seconds > MAX_VOICE_SECONDS) return `Voices can be up to ${MAX_VOICE_SECONDS / 60} minutes. Trim it and try again.`;
  return null;
}

/** How a recording's length reads on the timer, e.g. 1:05. */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** A sound file's name made from the file it came from: "Ada intro.mov" becomes "Ada intro.wav". */
export function wavName(name: string): string {
  const base = name.replace(/\.[^.]+$/u, "").trim() || "voice";
  return `${base.slice(0, 80)}.wav`;
}
