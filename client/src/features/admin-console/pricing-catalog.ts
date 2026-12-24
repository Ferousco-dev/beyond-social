/** What one credit is worth at the base price. Matches CreditValueUSD on the server. */
export const CREDIT_USD = 0.05;

export type PriceGroup = "Making videos" | "Editing" | "Writing help" | "Finding trends" | "Other";

export const PRICE_GROUPS: readonly PriceGroup[] = ["Making videos", "Editing", "Writing help", "Finding trends", "Other"];

interface Entry {
  readonly group: PriceGroup;
  readonly name: string;
  readonly gets: string;
}

const remix = (seconds: string, quality: string): Entry => ({
  group: "Making videos",
  name: `Remix a video, ${seconds} seconds, ${quality}`,
  gets: "Remakes a trending video in the customer's own style",
});

/** Every priced action in plain words: where it sits, its name, and what the customer gets for it. */
export const PRICE_CATALOG: Readonly<Record<string, Entry>> = {
  video_generate_second: { group: "Making videos", name: "Video, no sound", gets: "A new AI video clip" },
  video_generate_sound_second: { group: "Making videos", name: "Video with sound", gets: "A new AI video clip with its own sound" },
  video_generate_k4_second: { group: "Making videos", name: "Video, Kling 4.0", gets: "Used only while Kling 4.0 is on, above" },
  video_generate_seedance_second: { group: "Making videos", name: "Video, Seedance 2.5", gets: "Used only while Seedance 2.5 is on, above" },
  video_generate_seedance2_second: { group: "Making videos", name: "Video, Seedance 2.0", gets: "Used only while Seedance 2.0 is on, above" },
  video_generate_seedance2_fast_second: { group: "Making videos", name: "Video, Seedance 2.0 Fast", gets: "Used only while Seedance 2.0 Fast is on, above" },
  video_generate_seedance2_mini_second: { group: "Making videos", name: "Video, Seedance 2.0 Mini", gets: "Used only while Seedance 2.0 Mini is on, above" },
  video_generate_happywan_second: { group: "Making videos", name: "Video, HappyWan", gets: "Used only while HappyWan is on, above" },
  talking_photo_second: { group: "Making videos", name: "Talking photo", gets: "A photo of a person speaking the script" },
  speech_thousand_chars: { group: "Making videos", name: "Voiceover", gets: "Typed words turned into a spoken voice" },
  video_edit_second: { group: "Making videos", name: "Edit your own video", gets: "Changes a video the customer uploaded" },
  "video_transform:5:720p": remix("5", "720p"),
  "video_transform:5:1080p": remix("5", "1080p"),
  "video_transform:10:720p": remix("10", "720p"),
  "video_transform:10:1080p": remix("10", "1080p"),
  editor_captions: { group: "Editing", name: "Captions", gets: "Captions written from what is said in a video" },
  editor_assist: { group: "Editing", name: "Editor assistant", gets: "One message to the assistant in the editor" },
  editor_watch: { group: "Editing", name: "Assistant watches a clip", gets: "The assistant looks at a clip before suggesting edits" },
  ai_music: { group: "Editing", name: "AI music", gets: "Two new music tracks for a video" },
  image_edit: { group: "Editing", name: "Edit a picture", gets: "Changes a photo, like a new background" },
  script_write: { group: "Writing help", name: "Write a script", gets: "Turns an idea into a video script" },
  post_caption: { group: "Writing help", name: "Write a post caption", gets: "The text posted with the video" },
  autofill: { group: "Writing help", name: "Fill the form for me", gets: "Fills the new video form from one sentence" },
  storyboard: { group: "Writing help", name: "Plan the scenes", gets: "Splits a script into the shots of a video" },
  week_plan: { group: "Writing help", name: "Weekly video ideas", gets: "The ideas shown on the dashboard each week" },
  chat_message: { group: "Writing help", name: "Chat message", gets: "One message in the chat" },
  discovery_search: { group: "Finding trends", name: "Trending search", gets: "One search for trending videos" },
  video_analysis: { group: "Finding trends", name: "Study a video link", gets: "Works out why a pasted video does well" },
};

/** An action in plain words. An action added later without an entry still shows, under Other. */
export function describeAction(action: string): Entry {
  return PRICE_CATALOG[action] ?? { group: "Other", name: action.replaceAll(/[_:]/gu, " "), gets: "" };
}

const UNITS: Readonly<Record<string, string>> = {
  second: "per second of video",
  "1000 characters": "per 1,000 characters",
};

export function perUnit(unit: string): string {
  return UNITS[unit] ?? `per ${unit}`;
}

/** Dollars with two decimals, or three when a small amount needs them ($0.05, $0.003, $1.20). */
export function usd(value: number): string {
  const abs = Math.abs(value);
  const text = abs < 0.1 ? abs.toFixed(3).replace(/(\.\d\d)0$/u, "$1") : abs.toFixed(2);
  return `$${text}`;
}

/** What the customer pays, what it costs us, and what is left, for one unit. */
export function money(credits: number, costUsd: number): { readonly pays: number; readonly costs: number; readonly keeps: number } {
  const pays = credits * CREDIT_USD;
  return { pays, costs: costUsd, keeps: pays - costUsd };
}

export interface PriceLine {
  readonly action: string;
  readonly credits: number;
  readonly costUsd: number;
  readonly enabled: boolean;
}

/** The health line at the top: how many switched-on actions there are, and which of them lose money. */
export function priceHealth(lines: readonly PriceLine[]): { readonly on: number; readonly losing: readonly string[] } {
  const on = lines.filter((line) => line.enabled);
  const losing = on.filter((line) => money(line.credits, line.costUsd).keeps < 0).map((line) => line.action);
  return { on: on.length, losing };
}
