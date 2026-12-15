/**
 * Common target markets for social video discovery.
 * Prioritizes requested Southeast Asian and global hubs, with Other for custom typing.
 */
export const TARGET_COUNTRIES = [
  "Worldwide",
  "Singapore",
  "Malaysia",
  "Thailand",
  "Vietnam",
  "United States",
  "United Kingdom",
  "Canada",
  "Australia",
  "Indonesia",
  "Philippines",
  "India",
  "Japan",
  "South Korea",
  "Germany",
  "France",
  "Nigeria",
  "Kenya",
  "South Africa",
  "United Arab Emirates",
  "Saudi Arabia",
  "Brazil",
  "Mexico",
  "Other",
] as const;

export const OTHER_COUNTRY = "Other";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const NAMES = new Intl.DisplayNames(["en"], { type: "region" });

/** Every region English names, by lower-case name, built once. */
const CODES: ReadonlyMap<string, string> = (() => {
  const codes = new Map<string, string>();
  for (const first of LETTERS) {
    for (const second of LETTERS) {
      const code = first + second;
      const name = NAMES.of(code);
      if (name && name !== code && !codes.has(name.toLowerCase())) codes.set(name.toLowerCase(), code);
    }
  }
  return codes;
})();

/** The two-letter code for a country name, or "" for Worldwide or a name we cannot place. */
export function countryCode(name: string): string {
  return CODES.get(name.trim().toLowerCase()) ?? "";
}
