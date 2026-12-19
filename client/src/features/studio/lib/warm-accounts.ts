import { listConnections } from "@/features/connections/actions";

type Accounts = Awaited<ReturnType<typeof listConnections>>;

let early: Promise<Accounts> | null = null;

/** Asks for the connected accounts once, ahead of time, so Export opens with them already there. */
export function warmAccounts(): void {
  early ??= listConnections().catch(() => ({ ok: false as const, message: "Your accounts did not load. Check your connection and try again." }));
}

/** The early answer if there is one, used once; later opens ask afresh. */
export function takeAccounts(): Promise<Accounts> {
  const answer = early ?? listConnections();
  early = null;
  return answer;
}
