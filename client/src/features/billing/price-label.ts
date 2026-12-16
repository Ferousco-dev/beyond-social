/** A paid button's words with what it costs, e.g. "Generate captions · 10 credits". */
export function priceLabel(label: string, credits: number): string {
  return `${label} · ${credits.toLocaleString("en")} ${credits === 1 ? "credit" : "credits"}`;
}
