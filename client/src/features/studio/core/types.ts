import { z } from "zod";
import { CAPTION_ANIMATIONS, CAPTION_FONT_IDS } from "./caption-look.ts";

/** The shortest an item may be, in seconds. Anything shorter is unselectable on a timeline. */
export const MIN_DURATION = 0.1;

const timing = { id: z.string().min(1).max(64), start: z.number().min(0), duration: z.number().min(MIN_DURATION) };

export const TRANSITIONS = ["fade", "slide", "zoom", "wipe"] as const;
export type TransitionType = (typeof TRANSITIONS)[number];

/** How an item comes in. It plays over the first moments of the item. */
const transitionSchema = z.object({ type: z.enum(TRANSITIONS), duration: z.number().min(0.1).max(3) });
export type Transition = z.infer<typeof transitionSchema>;

/**
 * A moment where an item's position, size or opacity is pinned. Between
 * moments the value glides. `t` counts from the start of the item.
 */
const keyframeSchema = z.object({
  t: z.number().min(0),
  x: z.number().min(0).max(1).optional(),
  y: z.number().min(0).max(1).optional(),
  scale: z.number().min(0.05).max(4).optional(),
  opacity: z.number().min(0).max(1).optional(),
});
export type Keyframe = z.infer<typeof keyframeSchema>;

const animation = {
  transition: transitionSchema.optional(),
  keyframes: z.array(keyframeSchema).max(30).optional(),
};

const mediaFields = {
  ...timing,
  /** A reference to uploaded media, resolved to a playable address when the editor opens. */
  src: z.string().min(1).max(512),
  /** Where in the source this item begins, in seconds. */
  trimIn: z.number().min(0),
  /** Length of the whole source, which bounds how far an item can be extended. */
  sourceDuration: z.number().min(MIN_DURATION),
  volume: z.number().min(0).max(2),
  /** Playback speed. The item's length on the timeline is its source length divided by this. */
  speed: z.number().min(0.25).max(4).optional(),
};

export const CAPTION_PRESETS = ["pop", "classic", "karaoke", "pill", "box", "minimal"] as const;
export type CaptionPreset = (typeof CAPTION_PRESETS)[number];

/** A video shown small in a circle over the main video. Position is its centre; size is its width as a share of the frame's width. */
const bubbleSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  size: z.number().min(0.05).max(1),
  /** Hidden from the picture while its sound still plays. */
  hidden: z.boolean().optional(),
});

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const captionStyleSchema = z.object({
  /** How words are drawn. Projects saved before presets existed read as classic. */
  preset: z.enum(CAPTION_PRESETS).optional(),
  color: hex,
  /** Horizontal centre as a fraction of the frame width. Absent means the middle. */
  x: z.number().min(0).max(1).optional(),
  /** The colour of the word being spoken, for presets that mark it. */
  highlight: hex.optional(),
  size: z.number().min(8).max(200),
  /** Vertical position as a fraction of the frame height, 0 at the top. */
  y: z.number().min(0).max(1),
  /** Words drawn in their own colour, keyed by the word in lower case without punctuation. */
  keywords: z.record(z.string().max(40), hex).optional(),
  /** The font every word is set in. Absent means the default. */
  font: z.enum(CAPTION_FONT_IDS).optional(),
  /** The font key words are set in, so they stand apart from the words around them. Absent means the caption's own. */
  keyFont: z.enum(CAPTION_FONT_IDS).optional(),
  /** How much bigger key words are than the words around them. */
  keyScale: z.number().min(1).max(2).optional(),
  /** Key words in capital letters. */
  keyCaps: z.boolean().optional(),
  /** Every word in capital letters. */
  uppercase: z.boolean().optional(),
  /** A line drawn around every letter, in this colour. */
  outline: hex.optional(),
  /** How the words arrive. Absent means they pop in. */
  animation: z.enum(CAPTION_ANIMATIONS).optional(),
});
export type CaptionStyle = z.infer<typeof captionStyleSchema>;

const wordSchema = z.object({ text: z.string().max(80), start: z.number().min(0), end: z.number().min(0) });

export const itemSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("video"), ...mediaFields, ...animation, bubble: bubbleSchema.optional() }),
  z.object({ kind: z.literal("audio"), ...mediaFields }),
  z.object({
    kind: z.literal("image"),
    ...timing,
    src: z.string().min(1).max(512),
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    scale: z.number().min(0.05).max(4),
    ...animation,
  }),
  z.object({
    kind: z.literal("text"),
    ...timing,
    text: z.string().max(500),
    style: captionStyleSchema,
    ...animation,
  }),
  z.object({
    kind: z.literal("caption"),
    ...timing,
    text: z.string().max(500),
    /** Word timings relative to the start of the item, when the caption came from speech. */
    words: z.array(wordSchema).max(200).optional(),
    style: captionStyleSchema,
  }),
]);
export type Item = z.infer<typeof itemSchema>;

/** Which kinds of item each kind of track holds. The overlay track holds pictures, and videos shown in a bubble. */
export const TRACK_ACCEPTS = { text: ["text"], video: ["video"], audio: ["audio"], overlay: ["image", "video"], caption: ["caption"] } as const satisfies Record<string, readonly Item["kind"][]>;
export type TrackKind = keyof typeof TRACK_ACCEPTS;

const trackSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(["text", "video", "audio", "overlay", "caption"]),
  items: z.array(itemSchema).max(500),
});
export type Track = z.infer<typeof trackSchema>;

/** A file brought into the project, kept so it can be placed on the timeline again. */
export const assetSchema = z.object({
  src: z.string().min(1).max(512),
  name: z.string().min(1).max(120),
  kind: z.enum(["video", "audio", "image"]),
  duration: z.number().min(0).optional(),
  /** Someone talks in this file: a voiceover, a talking clip, or speech the captions heard. Unknown when left out. */
  speech: z.boolean().optional(),
  /** Made by AI, so it has none of a real camera's grain. */
  ai: z.boolean().optional(),
});
export type Asset = z.infer<typeof assetSchema>;

/** One person's line in a conversation: its own lip-sync job, placed in order once every turn is done. */
export const conversationTurnSchema = z.object({
  jobId: z.string().uuid(),
  faceAssetId: z.string().uuid(),
  voiceAssetId: z.string().uuid(),
  words: z.string().max(5000),
  state: z.enum(["running", "completed", "failed"]),
  /** The finished clip, kept so a reload does not copy it again. */
  mediaId: z.string().uuid().optional(),
  seconds: z.number().min(0).optional(),
});
export type ConversationTurnJob = z.infer<typeof conversationTurnSchema>;

/** One clip of a long video. It is submitted when a slot is free, so jobId is absent until then. */
export const longPartSchema = z.object({
  /** Makes a re-sent submission the same request, so a reload cannot pay for a clip twice. */
  key: z.string().uuid(),
  prompt: z.string().max(2500),
  seconds: z.number().int().min(3).max(15),
  state: z.enum(["pending", "running", "completed", "failed"]),
  jobId: z.string().uuid().optional(),
  /** The finished clip, kept so a reload does not copy it again. */
  mediaId: z.string().uuid().optional(),
  message: z.string().max(300).optional(),
  /** The words said in this part, planned with the video; absent on parts planned before voices were made per part. */
  says: z.string().max(400).optional(),
  /** Said to the camera. With `spoken` the clip is filmed with the words in it; without, a voice is made first and a face lip-synced to it. */
  talk: z.boolean().optional(),
  /** The video model films the person saying the words and makes the voice itself, in the same clip. */
  spoken: z.boolean().optional(),
  /** The short cuts this part is filmed as, adding up to its length; absent when it is one take. */
  shots: z
    .array(z.object({ prompt: z.string().min(1).max(500), seconds: z.number().int().min(2).max(5) }))
    .min(2)
    .max(5)
    .optional(),
  /** Names the voice purchase, apart from the clip's key. */
  voiceKey: z.string().uuid().optional(),
  voiceJobId: z.string().uuid().optional(),
  /** The voice laid under a clip whose words are heard over the pictures. */
  voiceMediaId: z.string().uuid().optional(),
  /** Its words are in the voice take of an earlier part, so it has no voice of its own. */
  inTake: z.boolean().optional(),
  /** The picture this part starts from, when each part has its own; otherwise the video's one picture. */
  imageMediaId: z.string().uuid().optional(),
  /** The picked person's photo, kept in every shot of this part. */
  personMediaId: z.string().uuid().optional(),
  /** A recording of that person talking, so the words they say in a spoken part are in their voice. */
  personVoiceMediaId: z.string().uuid().optional(),
  /** More of the person's own pictures of the room this part shows. */
  placeMediaIds: z.array(z.string().uuid()).max(8).optional(),
  /** What this part shows, once the person has checked it: them talking, or a saved picture with their voice over it. */
  onScreen: z.enum(["person", "place"]).optional(),
  /** Who holds the phone for the whole part: the person, or someone standing back. */
  filmedBy: z.enum(["self", "other", "reference"]).optional(),
  /** What the words are said in, as an English name. */
  language: z.string().max(40).optional(),
  /** How this part is filmed and how the person talks in it, in their own words. */
  camera: z.string().max(400).optional(),
  manner: z.string().max(400).optional(),
  /** The video whose movement this part follows, and where its short piece begins, in seconds. */
  referenceMediaId: z.string().uuid().optional(),
  referenceStart: z.number().min(0).max(600).optional(),
  /** The person's own footage: its whole length, so the clip can be stretched in the editor. Nothing is made for it. */
  sourceSeconds: z.number().positive().max(3600).optional(),
  /** Where in that footage this part starts, when a long video is cut into several parts. */
  trimIn: z.number().min(0).max(3600).optional(),
  /** Plays in a bubble over the footage instead of taking its own place in the video: the agent talking over their tour. */
  over: z.boolean().optional(),
  /** Where an over part starts, in seconds from the start of the video. */
  overAt: z.number().min(0).max(3600).optional(),
});
export type LongPart = z.infer<typeof longPartSchema>;

export const projectGenerationSchema = z.object({
  jobId: z.string().uuid(),
  script: z.string().max(5000),
  state: z.enum(["running", "completed", "failed"]),
  message: z.string().max(500).optional(),
  /** When it was started, in milliseconds, so the wait carries on after a reload. */
  startedAt: z.number().int().min(0).optional(),
  // "avatar" only appears in projects saved before trained avatars were
  // removed; it is read so those projects still open, never generated.
  generator: z.enum(["kie", "avatar", "live-avatar", "conversation", "long"]).optional(),
  turns: z.array(conversationTurnSchema).max(6).optional(),
  /** The clips of a long video, in the order they play. */
  parts: z.array(longPartSchema).max(24).optional(),
  /** The server's record of a long video it is making, once the editor has handed it over. */
  longVideoId: z.string().uuid().optional(),
  groupId: z.string().uuid().optional(),
  faceAssetId: z.string().uuid().optional(),
  voiceAssetId: z.string().uuid().optional(),
  direction: z.string().max(2000).optional(),
  seconds: z.number().int().min(3).max(15).optional(),
  aspectRatio: z.enum(["9:16", "16:9", "1:1"]).optional(),
  sound: z.boolean().optional(),
  notifyEmail: z.boolean().optional(),
  imageMediaId: z.string().uuid().optional(),
  /** Who is on camera and where, sent with every part of a long video so they stay the same. */
  look: z.string().max(300).optional(),
  /** Where a long video's first part sits on the timeline, fixed when the first part lands. */
  timelineStart: z.number().min(0).max(36_000).optional(),
  /** The one voice every part of a long video speaks in. */
  voice: z.string().max(40).optional(),
  /** The one voiceover laid over a long video's silent clips, placed once they are all in. */
  voiceoverMediaId: z.string().uuid().optional(),
  voiceoverSeconds: z.number().min(0).max(600).optional(),
});
export type ProjectGeneration = z.infer<typeof projectGenerationSchema>;

export const projectSchema = z.object({
  version: z.literal(1),
  width: z.number().int().min(16).max(4096),
  height: z.number().int().min(16).max(4096),
  fps: z.number().min(1).max(120),
  tracks: z.array(trackSchema).max(24),
  assets: z.array(assetSchema).max(100).optional(),
  generation: projectGenerationSchema.optional(),
  /** The look picked for the captions, kept before there are any. */
  captionStyle: captionStyleSchema.optional(),
});
export type Project = z.infer<typeof projectSchema>;

export type Result<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: string };
