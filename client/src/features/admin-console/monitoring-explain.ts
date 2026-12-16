/**
 * Monitoring in plain words: why something failed, whether it is a real
 * problem or the customer's own limit, and the one line at the top that says
 * whether anything needs attention.
 */

export type Reason = "limit" | "slow" | "service" | "content" | "reconnect" | "platform" | "other";

export interface Failure {
  readonly source: string;
  readonly name: string;
  readonly message: string;
  readonly at: string;
}

export const REASONS: Readonly<Record<Reason, { readonly label: string; readonly problem: boolean }>> = {
  limit: { label: "Customer hit a limit or ran out of credits", problem: false },
  content: { label: "The AI refused what was asked for", problem: false },
  reconnect: { label: "The customer needs to reconnect their account", problem: false },
  slow: { label: "The AI service took too long", problem: true },
  service: { label: "The AI service had a problem", problem: true },
  platform: { label: "The platform refused the post", problem: true },
  other: { label: "Something else went wrong", problem: true },
};

const PLATFORMS: Readonly<Record<string, string>> = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube", facebook: "Facebook" };

export function reasonFor(failure: Failure): Reason {
  const text = failure.message.toLowerCase();
  if (/usage limit|limit reached|insufficient credits|not enough credits|daily (cap|limit)/u.test(text)) return "limit";
  if (/safety|policy|nsfw|moderat|sensitive|inappropriate/u.test(text)) return "content";
  if (failure.source === "publishing") {
    if (/token|expired|revoked|unauthori|reconnect|permission|auth/u.test(text)) return "reconnect";
    return "platform";
  }
  if (/time(d)? ?out|took too long/u.test(text)) return "slow";
  if (/provider|upstream|unavailable|quota|refused|rejected|5\d\d|kie|gemini|apify/u.test(text)) return "service";
  return "other";
}

/** What failed, in words: "A video" or "A post to TikTok". */
export function whatFailed(failure: Failure): string {
  if (failure.source === "publishing") return `A post to ${PLATFORMS[failure.name.toLowerCase()] ?? failure.name}`;
  return /analy|watch/u.test(failure.name) ? "Studying a video" : "A video";
}

export function wasCharged(failure: Failure): boolean | null {
  const text = failure.message.toLowerCase();
  if (/not charged|refunded|no charge/u.test(text)) return false;
  return null;
}

/** How many failures there were for each reason, most first. */
export function reasonCounts(failures: readonly Failure[]): readonly { readonly reason: Reason; readonly count: number }[] {
  const counts = new Map<Reason, number>();
  for (const failure of failures) counts.set(reasonFor(failure), (counts.get(reasonFor(failure)) ?? 0) + 1);
  return [...counts.entries()].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count);
}

export interface Health {
  readonly servicesDown: readonly string[];
  readonly openAlerts: number;
  readonly failures: readonly Failure[];
  readonly oldestWaitingAt: string | null;
  readonly postsFailedToday: number;
  readonly now: Date;
}

const DAY = 24 * 60 * 60 * 1000;
const STUCK_AFTER = 15 * 60 * 1000;
const FAILING_TODAY = 3;

/** Everything that needs the owner's attention right now, as short sentences. Empty means all is well. */
export function needsAttention(health: Health): readonly string[] {
  const out: string[] = health.servicesDown.map((name) => `${name} is not working`);
  if (health.openAlerts > 0) out.push("An AI service is running low on credit or refused its key. Check Provider keys.");
  const recentProblems = health.failures.filter(
    (failure) => health.now.getTime() - Date.parse(failure.at) < DAY && REASONS[reasonFor(failure)].problem && failure.source !== "publishing",
  ).length;
  if (recentProblems >= FAILING_TODAY) out.push(`${recentProblems} videos failed today because of a problem on our side`);
  if (health.oldestWaitingAt && health.now.getTime() - Date.parse(health.oldestWaitingAt) > STUCK_AFTER) out.push("Videos have been waiting to start for over 15 minutes");
  if (health.postsFailedToday > 0) out.push(`${health.postsFailedToday} ${health.postsFailedToday === 1 ? "post" : "posts"} failed to go out today`);
  return out;
}
