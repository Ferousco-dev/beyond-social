const CHECK_ORIGIN = "https://same-site.invalid";

/**
 * Only same-site paths are followed after sign-in. Browsers drop tabs and
 * newlines and read a backslash as a slash, so `/<tab>/host` and `/\host` both
 * become `//host`. Any of those characters, or anything the browser would read
 * as another site, gives the fallback.
 */
export function safeRedirect(value: string | null | undefined, fallback = "/dashboard"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return fallback;
  if ([...value].some(isUnsafeCharacter)) return fallback;
  if (new URL(value, CHECK_ORIGIN).origin !== CHECK_ORIGIN) return fallback;
  return value;
}

function isUnsafeCharacter(character: string): boolean {
  const code = character.charCodeAt(0);
  return code < 0x20 || code === 0x7f || character === "\\";
}
