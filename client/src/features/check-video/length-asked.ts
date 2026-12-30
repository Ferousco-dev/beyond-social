import { LONGEST } from "../new-video/start-video.ts";
import { SHORTEST_CLIP } from "./cuts.ts";

const SHORTEST = 5;
/** How much of the video is left after "make it shorter", and how much it grows after "make it longer". */
const SHORTER = 0.75;
const LONGER = 1.3;

const NUMBERS: Readonly<Record<string, number>> = { five: 5, ten: 10, fifteen: 15, twenty: 20, "twenty five": 25, thirty: 30, "forty five": 45, forty: 40, sixty: 60, ninety: 90, one: 1, two: 2, three: 3 };
const SPELT = new RegExp(`\\b(${Object.keys(NUMBERS).sort((a, b) => b.length - a.length).join("|")})(?= (?:sec|min))`, "gu");
/** One piece of the video or its wording, so the request is not about how long the whole video runs. */
const ONE_PIECE = /\b(?:first|opening|hook|intro|introduction|ending|outro|clips?|parts?|lines?|scenes?|shots?|words?|sentences?|captions?|pauses?|title|last (?:one|\d+|few|second))\b/u;
/** Something to say in the video, such as "5 minutes from the station", is not its length. */
const SAID = /\b(?:say|says|mention|tell|talk about|add that)\b|\d+ seconds (?:from|away|walk|drive|to|by|on foot)\b/u;
const TIME = "(\\d+) ?(?:s|sec|secs|seconds?)\\b";

function clamp(seconds: number): number {
  return Math.min(LONGEST, Math.max(SHORTEST, Math.round(seconds)));
}

/** Lower case, with every length written as whole seconds. */
function plainly(change: string): string {
  return change
    .toLowerCase()
    .replace(/[-\s]+/gu, " ")
    .replace(SPELT, (name) => String(NUMBERS[name] ?? name))
    .replace(/(\d+) ?(?:m|mins?|minutes?)\b(?: (?:and )?(\d+) ?(?:s|secs?|seconds?)\b)?/gu, (_, minutes: string, seconds: string | undefined) => `${Number(minutes) * 60 + Number(seconds ?? 0)} seconds`)
    .trim();
}

function wholeLength(text: string): number | null {
  const named = new RegExp(`\\b(?:video|it|this|length)\\b((?: [^ .,]+){0,4}?) ${TIME}`, "u").exec(text);
  if (named && !ONE_PIECE.test(named[1] ?? "") && !/^ (?:for|after|at)\b/u.test(named[1] ?? "")) return Number(named[2]);
  const video = new RegExp(`${TIME} (?:long )?(?:video|version)\\b`, "u").exec(text);
  if (video) return Number(video[1]);
  if (ONE_PIECE.test(text)) return null;
  const bare = new RegExp(`(?:^|\\b(?:to|under|below|within|max|maximum) )(?:(?:only|just|about|around|max|under|to|make) )*${TIME}`, "u").exec(text);
  return bare ? Number(bare[1]) : null;
}

/**
 * How long the video should run after a change typed in plain words, or null
 * when the change is not about its length. "Make it shorter" keeps every
 * picture when there is time for them all.
 */
export function lengthAsked(change: string, seconds: number, pictures: number): number | null {
  const text = plainly(change);
  if (SAID.test(text)) return null;
  const less = new RegExp(`\\b(?:cut|remove|trim|drop|shave|take|lose)(?: (?:off|out|about|another))* ${TIME}|\\b(?:shorten|shorter|reduce|cut|trim|down)\\b[^.]*\\bby (?:about )?${TIME}|${TIME} shorter`, "u").exec(text);
  if (less) return clamp(seconds - Number(less[1] ?? less[2] ?? less[3]));
  const more = new RegExp(`\\badd(?: (?:about|another))* ${TIME}|\\b(?:extend|longer|lengthen)\\b[^.]*\\bby (?:about )?${TIME}|${TIME} longer`, "u").exec(text);
  if (more) return clamp(seconds + Number(more[1] ?? more[2] ?? more[3]));
  const whole = wholeLength(text);
  if (whole !== null) return clamp(whole);
  if (ONE_PIECE.test(text)) return null;
  if (/\b(?:in half|half (?:the|as|of))\b/u.test(text)) return clamp(seconds / 2);
  if (/\b(?:not|don't|dont|no) (?:make it |be |too |any )*(?:shorter|longer|shorten)\b/u.test(text)) return null;
  if (/\b(?:shorter|shorten|too long|less long)\b/u.test(text)) {
    const cut = Math.floor(seconds * SHORTER);
    const roomForAll = pictures * SHORTEST_CLIP;
    return clamp(roomForAll < seconds ? Math.max(cut, roomForAll) : cut);
  }
  return /\b(?:longer|lengthen|too short)\b/u.test(text) ? clamp(Math.ceil(seconds * LONGER)) : null;
}
