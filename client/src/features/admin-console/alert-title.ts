const NAMES: Readonly<Record<string, string>> = { kie: "KIE", apify: "Apify", gemini: "Gemini", resend: "Resend", stripe: "Stripe" };

const CRASHES: Readonly<Record<string, string>> = { server_error: "Server error", page_error: "Page crashed" };

/** Whether an alert's message is worth showing under its title. */
export function showsMessage(kind: string): boolean {
  return kind in CRASHES || kind === "ledger_mismatch";
}

/** One title for every alert kind, so each admin page names it the same way. */
export function alertTitle(alert: { readonly kind: string; readonly provider: string }): string {
  const crash = CRASHES[alert.kind];
  if (crash) return `${crash} · ${alert.provider}`;
  if (alert.kind === "ledger_mismatch") return "Credits · balance does not match its history";
  if (alert.kind === "quota") return `${NAMES[alert.provider] ?? alert.provider} · running out of credit`;
  if (alert.kind === "auth") return `${NAMES[alert.provider] ?? alert.provider} · key refused`;
  return `${NAMES[alert.provider] ?? alert.provider} · ${alert.kind.replaceAll("_", " ")}`;
}
