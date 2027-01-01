import { PRICE_NAMES } from "../settings/price-names.ts";

const KIND_NAMES: Readonly<Record<string, string>> = {
  grant: "Welcome credits",
  purchase: "Credits added",
  reserve: "Used",
  settle: "Adjusted",
  refund: "Refunded",
  adjust: "Adjustment",
};

/** What a line of the credit history is called: what the credits were spent on, or else the kind of change. */
export function entryName(kind: string, reason: string): string {
  const spentOn = kind === "reserve" ? PRICE_NAMES[reason]?.name : undefined;
  return spentOn ?? KIND_NAMES[kind] ?? kind;
}
