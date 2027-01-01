/*
 * What the week's ideas card shows, worked out apart from the card so it can
 * be tested: the date each idea falls on and which ideas are still ahead.
 */

export const WEEK_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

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

/** Whether a plan is for the industry the person is in now. One from before industries were kept fits nobody who has picked one. */
export function fitsIndustry(planned: string, industry: string): boolean {
  return planned === industry;
}

const LOOK_EVERY_MS = 2_500;
/** A little longer than the server ever looks, so a search it will still finish is never given up on. */
const LOOK_FOR_MS = 6 * 60_000;

const MISSES_IN_A_ROW = 4;

/** Asks until the industry's best videos are in. The server always gives an answer in the end; this only stops a page left open. A question that fails is asked again a few times. */
export async function waitForExamples(ready: () => Promise<boolean | null>, pause: (ms: number) => Promise<void>): Promise<void> {
  let missed = 0;
  for (let waited = 0; waited < LOOK_FOR_MS; waited += LOOK_EVERY_MS) {
    const found = await ready().catch(() => null);
    if (found) return;
    missed = found === null ? missed + 1 : 0;
    if (missed === MISSES_IN_A_ROW) return;
    await pause(LOOK_EVERY_MS);
  }
}

export function lengthLabel(seconds: number | undefined): string | null {
  if (!seconds || seconds <= 0) return null;
  return seconds < 60 ? `${seconds}s` : `${Math.round(seconds / 30) / 2} min`;
}

/** The seven dates of a week from its Monday, or of the week `now` is in. */
export function weekDates(week: string | undefined, now: Date): readonly { readonly name: string; readonly date: number; readonly today: boolean }[] {
  const monday = (week ? weekMonday(week) : null) ?? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - weekdayIndex(now)));
  return WEEK_DAYS.map((name, index) => {
    const date = new Date(monday.getTime() + index * 86_400_000);
    return { name, date: date.getUTCDate(), today: date.toISOString().slice(0, 10) === now.toISOString().slice(0, 10) };
  });
}
