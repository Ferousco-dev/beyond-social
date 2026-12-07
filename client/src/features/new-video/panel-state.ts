import { type NewVideoOptionId } from "./options.ts";

/**
 * What the New Video panels are keyed on. Only parts of the address that come
 * from a real navigation (a draft or a shared link) belong here. The open
 * option does not: opening a card changes the address without a server trip,
 * and the next server call (a photo upload) re-renders the page with it, which
 * must not throw away what the person typed.
 */
export function panelsKey(params: { readonly link?: string; readonly job?: string; readonly stage?: string }): string {
  return `${params.link ?? ""}|${params.job ?? ""}|${params.stage ?? ""}`;
}

/** The option to show once the address says `incoming`: only a change of address opens another one. */
export function optionAfter(seen: NewVideoOptionId | null, incoming: NewVideoOptionId | null, active: NewVideoOptionId | null): NewVideoOptionId | null {
  return incoming === seen ? active : incoming;
}
