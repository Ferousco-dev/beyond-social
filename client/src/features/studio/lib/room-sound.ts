import { roomTone } from "../core/room-tone.ts";
import { encodeWav } from "../core/speech.ts";

const RATE = 48_000;

let made: string | null = null;

/** A playable address for the room, made the first time it is asked for and kept. */
export function roomUrl(): string {
  made ??= URL.createObjectURL(new Blob([encodeWav(roomTone(RATE), RATE)], { type: "audio/wav" }));
  return made;
}
