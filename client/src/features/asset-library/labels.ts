/** The first free form of a name: "Kitchen", then "Kitchen 2". The server keeps names unique within a kind. */
export function freeLabel(wanted: string, taken: readonly string[]): string {
  const used = new Set(taken.map((label) => label.toLowerCase()));
  for (let n = 1; ; n += 1) {
    const label = n === 1 ? wanted : `${wanted} ${n}`;
    if (!used.has(label.toLowerCase())) return label;
  }
}

/** The name a person gave a file, or nothing while it still has the one it was saved under. */
export function givenName(label: string): string {
  return /^(?:Photo|Video)(?: \d+)?$/u.test(label) ? "" : label;
}
