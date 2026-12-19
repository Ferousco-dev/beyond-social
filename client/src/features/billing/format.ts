/** 1000 and "usd" become "$10.00"; 12900 and "sgd" become "S$129". */
export function formatPrice(cents: number, currency: string): string {
  if (currency.toLowerCase() === "sgd") {
    const whole = cents % 100 === 0;
    return `S$${new Intl.NumberFormat("en-SG", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(cents / 100)}`;
  }
  return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100);
}

/** What one credit costs in this pack, for comparing packs. */
export function perCredit(cents: number, credits: number, currency: string): string {
  const each = cents / 100 / credits;
  if (currency.toLowerCase() === "sgd") return `S$${each.toFixed(3)}`;
  return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase(), minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(each);
}

/** Any plan but Free is paid for. */
export function isPaidPlan(plan: string): boolean {
  return plan !== "free" && plan !== "";
}

/** "starter" becomes "Starter"; the old single plan is "Pro". */
export function planLabel(plan: string): string {
  if (!isPaidPlan(plan)) return "Free";
  return plan.charAt(0).toUpperCase() + plan.slice(1);
}
