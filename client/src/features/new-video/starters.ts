import { REAL_ESTATE } from "../industry/words.ts";
import { businessStarters, type Starter } from "./business-starters.ts";
import { TRUTH, VOICE } from "./ideas.ts";

/** The three beats of a video, then how the person sounds and what they may claim. */
function brief(opening: string, middle: string, ending: string): string {
  return [`Opening: ${opening}`, `Middle: ${middle}`, `Ending: ${ending}`, VOICE, TRUTH].join("\n\n");
}

/** Full briefs for a property agent. */
function propertyStarters(property: string): Starter[] {
  return [
    {
      label: "Home tour",
      seconds: 30,
      wish: brief(
        `I walk in through the front of ${property}, already talking, and say the one thing I noticed first when I came here. No hello and no introduction.`,
        "I move from room to room without rushing. In each one I stop, touch or point at one real detail, and say what it changes about living here. Start with the living room and keep the best room for last.",
        "I stop in the best room, turn round to take it in, and smile. Then I ask people to message me if they want to walk through it themselves.",
      ),
    },
    {
      label: "One room",
      seconds: 15,
      wish: brief(
        `I am already standing in the best room of ${property}, looking around it. I turn and say why this is the room people remember.`,
        "I walk slowly across the room towards the window or the best corner. On the way I show the light, then how much space there is, then how someone would really use it on an ordinary evening.",
        "I stop, look back at the room once, and ask who they would want to sit here with. Then I tell them to message me to see it.",
      ),
    },
    {
      label: "New listing",
      seconds: 30,
      wish: brief(
        `I am just inside ${property}, a little excited, and I say it has only now come up for sale. My next line gives one true reason to keep watching.`,
        "I show the rooms in the order a visitor would see them. Each room gets one short point about daily life: where the morning light falls, where people would gather, where things get put away.",
        "I come back to the room we started in and slow down. I say that if this sounds like their kind of home, they should message me and I will arrange a viewing.",
      ),
    },
    {
      label: "For families",
      seconds: 30,
      wish: brief(
        `I am in the living room of ${property} and I ask parents one honest question about their mornings at home. I wait a beat, as if they are answering me.`,
        "I walk through a family's day here. Breakfast in the kitchen, school bags by the door, everyone together in the living room, then the bedrooms when it goes quiet. Use only the rooms in my photos, and point at something real in each.",
        "I sit down or lean somewhere comfortable and say who this home would suit. Then I offer to show them round myself, with the children if they like.",
      ),
    },
    {
      label: "First-time buyers",
      seconds: 30,
      wish: brief(
        "I start with a worry first-time buyers often tell me about, said kindly, the way they would say it. Then I say that is why I want to show them this place.",
        `I walk through ${property} and answer that worry with what we can see. One room for how easy it is to live in, one for how it could grow with them, one for the detail I would point out to my own family.`,
        "I stop and speak more quietly, like advice to someone I know. I say no question is too small, and they can message me and ask me anything.",
      ),
    },
    {
      label: "Open house",
      seconds: 30,
      wish: brief(
        `I am at ${property}, getting it ready, and I look up as if they have just arrived. I say the doors are opening soon and I want them to see it first.`,
        "I lead them in and give a quick taste of each room, never the whole thing. In every room I leave one thing for them to come and see for themselves, like the view, the light or how quiet it is.",
        "I stop by the door, wave them in and smile. I say to message me for the day and time, and to bring whoever will be living there with them.",
      ),
    },
  ];
}

/**
 * Ways to start a video, each a full brief in the words of the person's own
 * industry, so nobody faces an empty box and the script is never left to
 * guess. Who is filming is not said here: that is chosen on the script page.
 */
export function starters(industry: string, place: string): Starter[] {
  return industry === "" || industry === REAL_ESTATE ? propertyStarters(place) : businessStarters(industry, place);
}

/** Whether the box holds nothing of the person's own, so the starters can be offered without costing them their words. */
export function isStarter(wish: string, industry: string, place: string): boolean {
  return wish.trim() === "" || starters(industry, place).some((starter) => starter.wish === wish);
}
