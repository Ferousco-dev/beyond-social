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

/** The other ways people ask for less or more of it. "Short" alone only counts as a wish: "a short pause" is not one. */
const LESS = /\b(?:shorter|shorten|less long|not (?:so|that|as) long|too (?:long|lengthy)|more concise|condensed?|shrink|(?:cut|trim|bring) (?:it|this|the (?:video|script)) down|cut down|(?:reduce|decrease|lower|cut) (?:the |its )?(?:video |script )?(?:length|time|duration|seconds?)|make (?:it|this|the (?:video|script)|video|script) (?:very |more |really |a bit )?(?:short|brief|concise|quicker)|(?:reduce|decrease) (?:it|this|the (?:video|script))|(?:a|want) (?:very )?short (?:video|version|one)|(?:keep|make|have) (?:it|this|the (?:video|script)) (?:very |really |a bit |nice and )*(?:short|brief)|(?:trim|tighten|cut) (?:it|this|the (?:video|script)))\b|^(?:please |pls |plz )*(?:short|brief|trim|too long)(?: please| pls| plz)*$/u;
const MORE = /\b(?:longer|lengthen|too short|extend (?:it|this|the (?:video|script|length|time))|(?:increase|add to) (?:the |its )?(?:video |script )?(?:length|time|duration|seconds?)|make (?:it|this|the (?:video|script)|video|script) (?:very |more |really |a bit )?long)\b/u;

/** Making one thing in the video run longer or shorter, such as "show the kitchen longer", is not the whole video. */
const ONE_THING = /\b(?:make|show|hold|keep|stay|linger|leave|spend|film)(?: (?!the |my |our |his |her |their |your |each |every )[^ ]+)? (?:the|my|our|his|her|their|your|each|every) (?!(?:whole |entire |full |final )*(?:video|script|length|time|duration|thing|clip length)\b)/u;
/** "Make it 15": a number with no unit, said about the whole video. */
const BARE_NUMBER = /\b(?:make|keep|cut|trim|bring|get|reduce|shorten|extend|set)(?: (?:it|this|the (?:video|script|length)))(?: (?:to|down|up|about|around|only|just|under|be))* (\d{1,3})(?: max| please| pls)?$/u;

function clamp(seconds: number): number {
  return Math.min(LONGEST, Math.max(SHORTEST, Math.round(seconds)));
}

/** The same wishes in the other languages a script can be written in, turned into the English the rest reads. */
const ABROAD: readonly (readonly [RegExp, string])[] = [
  [/(?:开头|开场|结尾|标题|字幕|第[一二三\d]+[句段部]?)/gu, " opening "],
  [/四十五/gu, "45"], [/二十五/gu, "25"], [/十五/gu, "15"], [/九十/gu, "90"], [/六十/gu, "60"], [/三十/gu, "30"], [/二十/gu, "20"], [/十/gu, "10"], [/一分/gu, "1分"],
  [/(?:改成|改为|变成|做成|控制在|剪到|缩短到|缩到)/gu, " make it "],
  [/(\d+) ?(?:秒钟?|detik|segundos?|saat)/gu, "$1 seconds "], [/(\d+) ?(?:分钟?|menit|minutos?)/gu, "$1 minutes "],
  [/(?:短一?点|短些|更短|缩短|太长|精简|lebih (?:pendek|singkat|ringkas)|persingkat|perpendek|pendekkan|terlalu panjang|más cort[oa]|acórtal[oa]|acortar|demasiado larg[oa])/gu, " make it shorter "],
  [/(?:长一?点|长些|更长|加长|延长|太短|lebih panjang|perpanjang|panjangkan|más larg[oa]|alárgal[oa]|alargar)/gu, " make it longer "],
];

/** Lower case, with every length written as whole seconds. */
function plainly(change: string): string {
  return ABROAD.reduce((text, [said, means]) => text.replace(said, means), change.toLowerCase())
    .replace(/[-\s]+/gu, " ")
    .replace(SPELT, (name) => String(NUMBERS[name] ?? name))
    .replace(/\b(?:(?:a|1|one) minute and a half|(?:1|one) and a half minutes?)\b/gu, "90 seconds")
    .replace(/\bhalf a minute\b/gu, "30 seconds")
    .replace(/\ba minute\b/gu, "60 seconds")
    .replace(/(\d+\.\d+) ?(?:m|mins?|minutes?)\b/gu, (_, minutes: string) => `${Math.round(Number(minutes) * 60)} seconds`)
    .replace(/(\d+)\.\d+(?= ?(?:s|secs?|seconds?)\b)/gu, "$1")
    .replace(/\b((?:make|keep|cut|trim|bring|get|set|reduce|shorten|extend) (?:it |this |the (?:video|script) )?(?:to |down to |about |around )?|^)(\d):([0-5]\d)\b/gu, (_, before: string, minutes: string, seconds: string) => `${before}${Number(minutes) * 60 + Number(seconds)} seconds`)
    .replace(/(\d+) ?(?:m|mins?|minutes?)(?![a-z])(?: ?(?:and )?(\d+)(?: ?(?:s|secs?|seconds?)\b|(?= *(?:$|[,.;!?]| (?:please|pls|but|and)\b))))?/gu, (_, minutes: string, seconds: string | undefined) => `${Number(minutes) * 60 + Number(seconds ?? 0)} seconds`)
    .replace(/\bfrom \d+ ?(?:s|secs?|seconds?)?\b (?=(?:down |up )?to \d)/gu, "")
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

/** A new order after something to say, such as "say the price and make it shorter". */
const COMMAND = /^(?:please |pls |also |just )*(?:make|keep|cut|trim|bring|get|set|reduce|shorten|extend|lengthen)(?:$| (?:it|this|the (?:video|script|length))\b(?! (?:sound|look|feel|seem)))/u;
/** How long the video is now, which is not what is asked for when another length is named. */
const AS_IT_IS = /^(?:(?:the |this |my )?video|it|this) (?:is|runs|lasts)\b/u;

/** The separate wishes in one request. What follows "say" is something to say, so it is left out until the next order. */
function wishes(change: string): string[] {
  const all = plainly(change).split(/[,.;!?，。；！？]|\b(?:but|and|with|then|while|(?<!not )so)\b/u).map((wish) => wish.trim()).filter(Boolean);
  const said = all.findIndex((wish) => SAID.test(wish));
  const asked = all.filter((wish, at) => said === -1 || at < said || (!SAID.test(wish) && COMMAND.test(wish)));
  return [...asked.filter((wish) => !AS_IT_IS.test(wish)), ...asked.filter((wish) => AS_IT_IS.test(wish))];
}

const REFUSED = /\b(?:not|don't|dont|no|never) (?:make it |be |too |any |make the video )*(?:shorter|longer|shorten|short|long|too short|too long)\b/u;

/** A length named in one wish, by itself or as so much more or less. */
function named(text: string, seconds: number): number | null {
  const less = new RegExp(`\\b(?:cut|remove|trim|drop|shave|take|lose)(?: (?:off|out|about|another|the|first|last))* ${TIME}|\\b(?:shorten|shorter|reduce|cut|trim|down)\\b[^.]*\\bby (?:about )?${TIME}|${TIME} shorter`, "u").exec(text);
  if (less) return seconds - Number(less[1] ?? less[2] ?? less[3]);
  const more = new RegExp(`\\badd(?: (?:about|another))* ${TIME}|\\b(?:extend|longer|lengthen)\\b[^.]*\\bby (?:about )?${TIME}|${TIME} longer`, "u").exec(text);
  if (more) return seconds + Number(more[1] ?? more[2] ?? more[3]);
  const bare = BARE_NUMBER.exec(text) ?? /^(\d{1,3})$/u.exec(text) ?? /\b(?:want|need)(?: (?:it|this|the video))?(?: (?:to be|at|about|around|only|just))* (\d{2,3})$/u.exec(text);
  return wholeLength(text) ?? (bare ? Number(bare[1]) : null);
}

/** Less or more of the whole video, with no length named. */
function wished(text: string, seconds: number, pictures: number): number | null {
  if (ONE_PIECE.test(text) || ONE_THING.test(text) || REFUSED.test(text)) return null;
  if (/\b(?:in half|half (?:the|as|of))\b/u.test(text)) return seconds / 2;
  if (LESS.test(text)) {
    const cut = Math.floor(seconds * SHORTER);
    const roomForAll = pictures * SHORTEST_CLIP;
    return roomForAll < seconds ? Math.max(cut, roomForAll) : cut;
  }
  return MORE.test(text) ? Math.ceil(seconds * LONGER) : null;
}

/**
 * How long the video should run after a change typed in plain words, or null
 * when the change is not about its length. A length someone names wins over
 * "shorter" said beside it. "Make it shorter" keeps every picture when there
 * is time for them all.
 */
export function lengthAsked(change: string, seconds: number, pictures: number): number | null {
  const all = wishes(change);
  for (const read of [named, (text: string) => wished(text, seconds, pictures)]) {
    for (const wish of all) {
      const found = read(wish, seconds);
      if (found !== null) return clamp(found);
    }
  }
  return null;
}

/** Whether a change sounds like it is about the length of the whole video, for when lengthAsked could not read one. */
export function soundsLikeLength(change: string): boolean {
  return wishes(change).some((wish) => !ONE_PIECE.test(wish) && !ONE_THING.test(wish) && !REFUSED.test(wish) && /\b(?:short(?:er|en)?|brief|longer|length|lengthy|trim|duration|seconds?|too long|quick(?:er)?)\b/u.test(wish));
}
