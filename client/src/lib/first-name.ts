/** The first name someone signed up with, with a capital letter, or nothing. */
export function firstName(full: string): string {
  const first = full.trim().split(/\s+/u)[0] ?? "";
  return first.charAt(0).toUpperCase() + first.slice(1);
}
