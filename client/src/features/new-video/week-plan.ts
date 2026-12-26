/*
 * What the week's ideas card shows, worked out apart from the card so it can
 * be tested: the date each idea falls on, which ideas are still ahead, and
 * the line that says what the ideas were based on.
 */

/** Off by the owner, 25 Dec 2026: New Video shows only the ready ideas. Turn it on to bring "Plan my week" back. */
export const WEEKLY_IDEAS: boolean = false;

export const WEEK_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

export interface Basis {
  readonly videos: number;
  readonly posts: number;
}

export interface DatedIdea<T> {
  readonly idea: T;
  readonly dayIndex: number;
  readonly date: Date;
  readonly when: "today" | "ahead" | "earlier";
}

/** The Monday of an ISO week such as 2026-W51, at midnight UTC. Null when the week is not one. */
export function weekMonday(week: string): Date | null {
  const match = /^(\d{4})-W(\d{2})$/u.exec(week);
  if (!match) return null;
  const year = Number(match[1]);
  const number = Number(match[2]);
  if (number < 1 || number > 53) return null;
  const fourth = new Date(Date.UTC(year, 0, 4));
  const back = (fourth.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(year, 0, 4 - back + (number - 1) * 7));
}

/** Monday is 0 and Sunday is 6, in UTC like the server that plans the week. */
export function weekdayIndex(now: Date): number {
  return (now.getUTCDay() + 6) % 7;
}

export function shortDate(date: Date): string {
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

/** "14 to 20 Dec", or "28 Dec to 3 Jan" across a month. */
export function weekRange(monday: Date): string {
  const sunday = new Date(monday.getTime() + 6 * 86_400_000);
  if (monday.getUTCMonth() === sunday.getUTCMonth()) return `${monday.getUTCDate()} to ${shortDate(sunday)}`;
  return `${shortDate(monday)} to ${shortDate(sunday)}`;
}

/**
 * The ideas in the order to show them: today first, then the days ahead, then
 * the ones whose day has passed, which can still be made. An idea with a day
 * the card does not know keeps its place among the ones ahead.
 */
export function orderIdeas<T extends { readonly day: string }>(ideas: readonly T[], week: string, now: Date): DatedIdea<T>[] {
  const monday = weekMonday(week);
  const thisWeek = monday !== null && now.getTime() >= monday.getTime() && now.getTime() < monday.getTime() + 7 * 86_400_000;
  const today = thisWeek ? weekdayIndex(now) : -1;
  const dated = ideas.map((idea): DatedIdea<T> => {
    const known = WEEK_DAYS.indexOf(idea.day as (typeof WEEK_DAYS)[number]);
    const dayIndex = known === -1 ? 7 : known;
    const date = new Date((monday ?? now).getTime() + Math.min(dayIndex, 6) * 86_400_000);
    const when = dayIndex === today ? "today" : dayIndex < today ? "earlier" : "ahead";
    return { idea, dayIndex, date, when };
  });
  const rank = { today: 0, ahead: 1, earlier: 2 } as const;
  return dated.sort((a, b) => rank[a.when] - rank[b.when] || a.dayIndex - b.dayIndex);
}

/** What the plan learned from, said plainly, or how it will get better for someone new. */
export function basisLine(basis: Basis): string {
  const videos = basis.videos === 1 ? "1 video you made" : `${basis.videos} videos you made`;
  const posts = basis.posts === 1 ? "how your post did" : "how your posts did";
  if (basis.videos > 0 && basis.posts > 0) return `Based on your business, ${videos} and ${posts}.`;
  if (basis.videos > 0) return `Based on your business and ${videos}. Post your videos and the ideas will follow what people watch.`;
  if (basis.posts > 0) return `Based on your business and ${posts}.`;
  return "Based on what you told us about your business. The more you make and post, the better these ideas get.";
}

export function lengthLabel(seconds: number | undefined): string | null {
  if (!seconds || seconds <= 0) return null;
  return seconds < 60 ? `${seconds}s` : `${Math.round(seconds / 30) / 2} min`;
}

const PLATFORM_NAMES: Readonly<Record<string, string>> = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube Shorts" };

export function platformName(platform: string | undefined): string | null {
  return platform ? (PLATFORM_NAMES[platform] ?? null) : null;
}

/** The words handed to "Start with my own idea": the idea, plus its length and platform when known. */
export function ideaBrief(idea: { readonly idea: string; readonly seconds?: number; readonly platform?: string }): string {
  const extras = [idea.seconds ? `About ${idea.seconds} seconds` : null, platformName(idea.platform) ? `for ${platformName(idea.platform)}` : null].filter(Boolean);
  return extras.length > 0 ? `${idea.idea} ${extras.join(", ")}.` : idea.idea;
}

/** What a person still locked out of weekly ideas is told: how far they are, and what unlocks it. */
export function lockedLine(basis: { readonly videos: number; readonly unlock: number }): string {
  const left = Math.max(basis.unlock - basis.videos, 1);
  return `Make ${left} more ${left === 1 ? "video" : "videos"} and we'll plan your week for you, from what you make and what gets watched.`;
}
