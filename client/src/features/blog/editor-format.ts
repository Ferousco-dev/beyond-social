/** What the post editor's toolbar does to the text: plain functions, so they can be tested. */

export type Edit = { readonly value: string; readonly start: number; readonly end: number };

export type Format = "bold" | "italic" | "h2" | "h3" | "bullets" | "numbers" | "quote" | "link";

const WRAP: Partial<Record<Format, { readonly mark: string; readonly empty: string }>> = {
  bold: { mark: "**", empty: "bold words" },
  italic: { mark: "*", empty: "slanted words" },
};

const PREFIX: Partial<Record<Format, (index: number) => string>> = {
  h2: () => "## ",
  h3: () => "### ",
  bullets: () => "- ",
  numbers: (index) => `${index + 1}. `,
  quote: () => "> ",
};

/** Applies one toolbar button to the selected text, and says what to select after. */
export function applyFormat(value: string, start: number, end: number, format: Format): Edit {
  const selected = value.slice(start, end);
  const wrap = WRAP[format];
  if (wrap) {
    const words = selected || wrap.empty;
    const next = value.slice(0, start) + wrap.mark + words + wrap.mark + value.slice(end);
    return { value: next, start: start + wrap.mark.length, end: start + wrap.mark.length + words.length };
  }
  if (format === "link") {
    const words = selected || "link text";
    const inserted = `[${words}](https://)`;
    const urlStart = start + words.length + 3;
    return { value: value.slice(0, start) + inserted + value.slice(end), start: urlStart, end: urlStart + "https://".length };
  }
  const prefix = PREFIX[format];
  if (!prefix) return { value, start, end };
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  const lineEnd = value.indexOf("\n", end) === -1 ? value.length : value.indexOf("\n", end);
  const lines = value.slice(lineStart, lineEnd).split("\n");
  const changed = lines.map((line, index) => prefix(index) + line.replace(/^(#{1,6}\s+|[-*+]\s+|\d+[.)]\s+|>\s?)/, "")).join("\n");
  return { value: value.slice(0, lineStart) + changed + value.slice(lineEnd), start: lineStart, end: lineStart + changed.length };
}

/** Puts a picture on its own lines where the cursor is. */
export function insertPicture(value: string, at: number, src: string, alt: string): Edit {
  const before = value.slice(0, at);
  const after = value.slice(at);
  const lead = before === "" || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const trail = after.startsWith("\n\n") || after === "" ? "" : after.startsWith("\n") ? "\n" : "\n\n";
  const picture = `![${alt.replace(/[[\]]/g, "")}](${src})`;
  const next = before + lead + picture + trail + after;
  const cursor = before.length + lead.length + picture.length;
  return { value: next, start: cursor, end: cursor };
}

/** A picture's file name as words, used as its description until the admin writes one. */
export function altFromFile(name: string): string {
  return name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").trim().slice(0, 120);
}
