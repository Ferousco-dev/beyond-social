import { BOX_LENGTHS } from "./start-video.ts";
import { roomOf } from "../generate-form/asset-use.ts";
import { orderIdeas } from "./week-plan.ts";

/** The little film an idea card plays: a walk through the rooms, a count of three, or the person talking. */
export type Scene = "tour" | "reasons" | "talk";
const SCENES: readonly Scene[] = ["tour", "reasons", "talk"];

/** A ready idea under the box: tapping it puts the words and the length in. */
export interface BoxIdea {
  readonly title: string;
  readonly wish: string;
  readonly seconds: number;
  readonly today: boolean;
  readonly scene: Scene;
}

const SHOWN = 3;

/** The box length closest to the one an idea asks for. */
export function nearestLength(seconds: number): number {
  return BOX_LENGTHS.reduce<number>((best, length) => (Math.abs(length - seconds) < Math.abs(best - seconds) ? length : best), BOX_LENGTHS[0]);
}

/** This week's written ideas, today's first. */
export function weekIdeas(plan: { readonly week: string; readonly ideas: readonly { readonly title: string; readonly idea: string; readonly day: string; readonly seconds?: number }[] }, now: Date): BoxIdea[] {
  return orderIdeas(plan.ideas, plan.week, now)
    .slice(0, SHOWN)
    .map(({ idea, when }, index) => ({ title: idea.title, wish: directed(idea.idea), seconds: nearestLength(idea.seconds || 30), today: when === "today", scene: SCENES[index % SCENES.length] ?? "tour" }));
}

const VOICE = "How I sound: short sentences, warm and sure, like telling a friend. Never say stunning, dream home, nestled, must-see or hidden gem.";
const TRUTH = "Use only what is in my notes and what the photos show. If a price, size or distance is not there, leave it out.";

/** A short idea made into a full brief: how it opens, moves, sounds and ends. */
function directed(idea: string): string {
  return [
    idea.trim().slice(0, 500),
    "Opening, first 3 seconds: one line that stops the scroll, a true detail or a question. No hello, no introduction.",
    "Middle: every picture changes with a new point. Say what it means for daily life, not what anyone can already see.",
    "Ending: back to me. One clear thing to do next.",
    VOICE,
    TRUTH,
  ].join("\n\n");
}

/** The rooms by name, once each, in the order they were picked: "the living room, then the kitchen". */
function walk(labels: readonly string[]): string {
  const rooms = [...new Set(labels.map(roomOf).filter((room) => room !== "" && !/^(photo|video)$/u.test(room)))].slice(0, 6);
  return rooms.length > 1 ? rooms.join(", then ") : "the photos in the order I picked them";
}

/**
 * Ready briefs for someone with no week written yet. Each is a full direction
 * a video can be made from as it is, and asks only for what the asset holds.
 */
export function starterIdeas(name: string, labels: readonly string[] = []): BoxIdea[] {
  return [
    {
      title: "Quick tour",
      wish: [
        `Walk one viewer through ${name} as if they just stepped in with me.`,
        "Opening, first 3 seconds: I am already inside, mid-thought, with the one detail people remember after a viewing. No hello, no introduction.",
        `The walk: ${walk(labels)}. Move slowly, like a hand-held phone. In each room give one thing you only notice when standing there, then what it changes about an ordinary day. Never name the room and stop.`,
        "Before the last room, make them wait for it: \"But this is the one that gets people.\" Then let it sit on screen for a breath before I speak.",
        `Ending: back to my face. "Message me ${name} and I will show you around."`,
        VOICE,
        TRUTH,
      ].join("\n\n"),
      seconds: 30,
      today: false,
      scene: "tour",
    },
    {
      title: "Three reasons to view it",
      wish: [
        `Give three reasons to see ${name} this week, counted down so people stay for number one.`,
        "Opening, first 3 seconds: \"Most people scroll past this one. Here is what they miss.\" Say it to the camera, no hello.",
        "Three: something practical that makes life easier. Two: something you feel when you walk in. One: the strongest fact in my notes, held back until now.",
        "Each reason gets its own photo and one sentence of proof I can point at. Cut to the new photo on the number, not after it.",
        "Ending: back to my face. Ask which reason would get them through the door, then tell them to message me for a time.",
        VOICE,
        TRUTH,
      ].join("\n\n"),
      seconds: 30,
      today: false,
      scene: "reasons",
    },
    {
      title: "Who it suits",
      wish: [
        `Help the right buyer see themselves in ${name}, and be honest about who it is not for.`,
        "Opening, first 3 seconds, straight to camera: \"This home is not for everyone.\" Pause.",
        "Middle: describe one real day there, morning to night, using the photos as the places it happens. Talk about how someone lives, such as cooking every night or working from home. Never describe buyers by age, race, religion or family type.",
        "Then one honest line on who should skip it, if my notes give a reason.",
        "Ending: \"If that sounded like your day, message me.\" Hold my look for a beat.",
        VOICE,
        TRUTH,
      ].join("\n\n"),
      seconds: 15,
      today: false,
      scene: "talk",
    },
  ];
}
