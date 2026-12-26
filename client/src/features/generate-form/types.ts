import { type CameraKind } from "./camera-kinds.ts";
import type { Shot } from "./long-video";
import { type IdeaAttachment } from "./attachments.ts";
import { type HookKind } from "./hook-kinds.ts";
import { type Opening } from "./openings.ts";
import { type PlannedShot } from "./shot-plan.ts";
import { EMPTY_AUDIENCE, type AudienceChoice } from "./audience.ts";
import { DEFAULT_VOICE } from "./voices.ts";

/** One line of a conversation: who says it, in which saved voice, and the words. */
/** The most the script writer reads: what the person typed, plus how their reference video is built. The server holds the same limit. */
export const MAX_IDEA = 4000;

export interface ConversationTurn {
  id: string;
  faceAssetId: string;
  voiceAssetId: string;
  words: string;
}

export const MIN_TURNS = 2;
export const MAX_TURNS = 6;

export function newTurn(): ConversationTurn {
  return { id: crypto.randomUUID(), faceAssetId: "", voiceAssetId: "", words: "" };
}

/** One more person or place, picked in the form; an empty assetId is a row not filled in yet. */
export interface MoreShot {
  readonly kind: "face" | "environment";
  readonly assetId: string;
}

/** The most pictures one video can start clips from. */
export const MAX_SHOTS = 12;

export interface GenerateFormValues {
  /** Optional project name shown in the sidebar and editor header. */
  title: string;
  /** The idea the AI filled the form from, kept so the script can be rewritten for a new length. */
  idea: string;
  purpose: string;
  /** What the person typed when the purpose is Other. */
  purposeOther: string;
  objective: string;
  audience: AudienceChoice;
  product: string;
  country: string;
  language: string;
  platform: string;
  aspectRatio: "9:16" | "16:9" | "1:1";
  seconds: number;
  visualStyle: string;
  environment: string;
  contentKind: string;
  /** The kind of opening the person asked for; empty lets the AI pick. */
  hookKind: HookKind;
  camera: CameraKind;
  hook: string;
  scenes: string;
  dialogue: string;
  /** The cuts the AI planned for a clip of 15 seconds or less; null when there is no plan. */
  shots: readonly PlannedShot[] | null;
  /** What stays the same in every cut: the person, the clothes, the place, the light. */
  continuity: string;
  /** The series this video is the next episode of; "" when it is not one. */
  seriesId: string;
  /** The name of a new series this video starts; "" when it starts none. */
  seriesName: string;
  /** Other ways to open the planned clip, to make versions and compare them. */
  openings: readonly Opening[];
  tone: string;
  cta: string;
  /** Photos and videos the person attached to the idea, for the AI to look at. */
  attachments: IdeaAttachment[];
  /** The media the clip starts from: an attached photo, or the chosen face, product or environment picture. */
  firstFrameId: string;
  /** The picked person's photo, kept in every part of the video. Empty when no person is picked or theirs is not a picture. */
  personMediaId: string;
  /** A recording of the picked person talking, so a part they speak in is in their voice. */
  personVoiceMediaId: string;
  /** A video whose camera moves the picked person's video copies; empty when none was given. */
  referenceMediaId: string;
  /** How long that video runs, so each part copies its own stretch of it; 0 when unknown. */
  referenceSeconds: number;
  faceAssetId: string;
  voiceAssetId: string;
  productAssetId: string;
  environmentAssetId: string;
  /** More saved people and places, in order, each starting its own clip after the ones above. */
  moreShots: MoreShot[];
  /** Every picked picture and place video in order (person, product, place, then the rest): one part each. */
  assetShots: Shot[];
  /** One person, or several people taking turns. */
  speakerMode: "single" | "conversation";
  turns: ConversationTurn[];
  notifyEmail: boolean;
  /** The voice that reads a long video's voiceover. */
  voice: string;
  /** Anything else the person wants, in their words. Folded into the brief by the AI on Generate. */
  extras: string;
}

export const EMPTY_FORM: GenerateFormValues = {
  title: "",
  idea: "",
  purpose: "promotion",
  purposeOther: "",
  objective: "",
  audience: EMPTY_AUDIENCE,
  product: "",
  country: "",
  language: "English",
  platform: "TikTok",
  aspectRatio: "9:16",
  seconds: 8,
  visualStyle: "",
  environment: "",
  contentKind: "Mixed",
  hookKind: "",
  camera: "",
  hook: "",
  scenes: "",
  dialogue: "",
  shots: null,
  continuity: "",
  seriesId: "",
  seriesName: "",
  openings: [],
  tone: "Natural",
  cta: "",
  attachments: [],
  firstFrameId: "",
  personMediaId: "",
  personVoiceMediaId: "",
  referenceMediaId: "",
  referenceSeconds: 0,
  faceAssetId: "",
  voiceAssetId: "",
  productAssetId: "",
  environmentAssetId: "",
  moreShots: [],
  assetShots: [],
  speakerMode: "single",
  turns: [],
  notifyEmail: false,
  voice: DEFAULT_VOICE,
  extras: "",
};

export const PLATFORMS = ["TikTok", "Instagram Reels"] as const;
export const RATIOS = ["9:16", "16:9", "1:1"] as const;
export const CONTENT_KINDS = ["Human-led", "Product-focused", "Mixed"] as const;
/** The purpose as it should read in the brief: the typed one when Other is chosen. */
export function purposeLabel(values: Pick<GenerateFormValues, "purpose" | "purposeOther">): string {
  return values.purpose === "other" ? values.purposeOther.trim() : values.purpose;
}

/**
 * A person saved as a photo is filmed speaking in their own voice, so they stay on the clip road.
 * Only a person with no photo to film from, picked with a voice, is a talking video lip-synced to the recording.
 */
export function isTalking(values: Pick<GenerateFormValues, "faceAssetId" | "voiceAssetId" | "personMediaId">): boolean {
  return values.faceAssetId !== "" && values.voiceAssetId !== "" && values.personMediaId === "";
}

/** A conversation is ready when every turn has a face, a voice and its words. */
export function turnsReady(turns: readonly ConversationTurn[]): boolean {
  return turns.length >= MIN_TURNS && turns.every((turn) => turn.faceAssetId !== "" && turn.voiceAssetId !== "" && turn.words.trim() !== "");
}
