import { OTHER_INDUSTRY } from "../auth/schemas.ts";

export const REAL_ESTATE = "Real estate";

/** What a person's videos show, in the words of their own business. */
export interface PlaceWords {
  /** One of what they show: "property". */
  readonly one: string;
  /** The same, starting a label: "Property". */
  readonly title: string;
  /** More than one, as a heading. */
  readonly many: string;
  /** How they would say theirs: "my shop". */
  readonly mine: string;
  /** What the photos they add are used for. */
  readonly promise: string;
  /** A name such as the one they might type. */
  readonly sampleName: string;
  /** Notes such as the ones they might type. */
  readonly sampleNotes: string;
  /** What they might ask a video to do. */
  readonly sampleWish: (place: string) => string;
}

const PROPERTY: PlaceWords = {
  one: "property",
  title: "Property",
  many: "Properties",
  mine: "my property",
  promise: "Your videos show these rooms, exactly as they are.",
  sampleName: "YX home",
  sampleNotes: "4 rooms, high floor, 5 minutes to Yew Tee MRT, $780k",
  sampleWish: (place) => `Show ${place} to young families`,
};

function place(words: Pick<PlaceWords, "mine" | "sampleName" | "sampleNotes" | "sampleWish">): PlaceWords {
  return { one: "place", title: "Place", many: "Places", promise: "Your videos show what is in these photos, exactly as it is.", ...words };
}

const WORDS: Readonly<Record<string, PlaceWords>> = {
  "Ecommerce & retail": place({ mine: "my shop", sampleName: "Tiong Bahru shop", sampleNotes: "Handmade bags from $60, open 11am to 8pm, free delivery over $100", sampleWish: (at) => `Show the best seller at ${at}` }),
  "Hospitality & food": place({ mine: "my restaurant", sampleName: "Joo Chiat kitchen", sampleNotes: "Laksa $9, seats 30, open 11am to 9pm, closed Mondays", sampleWish: (at) => `Invite people to ${at} for the first time` }),
  "Health & fitness": place({ mine: "my studio", sampleName: "Novena studio", sampleNotes: "Small classes of 8, first class $15, showers and lockers", sampleWish: (at) => `Show beginners what a first visit to ${at} is like` }),
  Education: place({ mine: "my school", sampleName: "Bishan centre", sampleNotes: "Maths for ages 7 to 12, classes of 6, trial lesson $20", sampleWish: (at) => `Show parents a first lesson at ${at}` }),
  "Finance & insurance": place({ mine: "my office", sampleName: "Raffles Place office", sampleNotes: "Free first meeting, 12 years helping families, open weekdays", sampleWish: () => "Answer the question clients ask me most" }),
  "Entertainment & media": place({ mine: "my studio", sampleName: "Geylang studio", sampleNotes: "Live shows on Fridays, tickets $25, seats 80", sampleWish: (at) => `Take people behind the scenes at ${at}` }),
  "Marketing agency": place({ mine: "my office", sampleName: "Duxton office", sampleNotes: "Team of 6, food and retail brands, free first call", sampleWish: () => "Explain one mistake small brands make" }),
  "Technology & SaaS": place({ mine: "my office", sampleName: "One-north office", sampleNotes: "Booking app for salons, $29 a month, 14 days free", sampleWish: () => "Explain what we do in plain words" }),
  [OTHER_INDUSTRY]: place({ mine: "my place", sampleName: "Main branch", sampleNotes: "What you do, prices, opening times, where it is", sampleWish: (at) => `Show people around ${at}` }),
};

/** Someone who has not said what they do is spoken to as a property agent, as everyone was before it was asked. */
export function wordsFor(industry: string): PlaceWords {
  if (industry === "" || industry === REAL_ESTATE) return PROPERTY;
  return WORDS[industry] ?? (WORDS[OTHER_INDUSTRY] as PlaceWords);
}
