/**
 * What to tell the person about a clip our AI checked (server/internal/quality):
 * that it was made again because the first had a fault, and that their credits
 * went back when even the delivered clip still has one. Null when there is
 * nothing to say.
 */
export function qualityNote(result: Readonly<Record<string, unknown>> | null | undefined): string | null {
  const quality = result?.["quality"];
  if (typeof quality !== "object" || quality === null) return null;
  const remade = "remade" in quality && quality.remade === true;
  const refunded = "refunded" in quality && quality.refunded === true;
  const problems = "problems" in quality && Array.isArray(quality.problems) ? quality.problems.filter((p): p is string => typeof p === "string") : [];
  const fault = problems.length > 0 ? ` (${problems.join("; ")})` : "";
  if (refunded && remade) return `Our AI made this twice and both had faults${fault}. You have the better one, and your credits were returned.`;
  if (refunded) return `Our AI spotted a fault in this video${fault}, so your credits were returned.`;
  if (remade) return "Our AI spotted a fault in the first try and made it again for free.";
  return null;
}
