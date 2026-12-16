/**
 * A small Markdown reader for blog posts. It turns text into plain data that
 * React draws, so nothing a post contains is ever inserted as raw HTML: stray
 * tags are dropped, and links and pictures must use a safe address.
 */

export type Inline =
  | { readonly t: "text"; readonly v: string }
  | { readonly t: "strong"; readonly c: readonly Inline[] }
  | { readonly t: "em"; readonly c: readonly Inline[] }
  | { readonly t: "code"; readonly v: string }
  | { readonly t: "link"; readonly href: string; readonly c: readonly Inline[] }
  | { readonly t: "img"; readonly src: string; readonly alt: string };

export type Block =
  | { readonly t: "h2" | "h3"; readonly id: string; readonly c: readonly Inline[] }
  | { readonly t: "p"; readonly c: readonly Inline[] }
  | { readonly t: "ul" | "ol"; readonly items: readonly (readonly Inline[])[] }
  | { readonly t: "quote"; readonly c: readonly Inline[] }
  | { readonly t: "code"; readonly v: string }
  | { readonly t: "hr" }
  | { readonly t: "figure"; readonly src: string; readonly alt: string }
  | { readonly t: "table"; readonly head: readonly (readonly Inline[])[]; readonly rows: readonly (readonly (readonly Inline[])[])[] };

/** Where uploaded blog pictures are served on this site. */
export const BLOG_IMAGE_PATH = "/blog/images/";

/** A link may go to the web, an email address, or a page or heading on this site. */
export function safeHref(href: string): string | null {
  const value = href.trim();
  if (/^https?:\/\/[^\s"<>]+$/i.test(value) || /^mailto:[^\s"<>]+$/i.test(value)) return value;
  if (/^\/(?![/\\])[^\s"<>\\]*$/.test(value) || /^#[\w-]+$/.test(value)) return value;
  return null;
}

/** A picture may be one of our uploads or any https address. */
export function safeImageSrc(src: string): string | null {
  const value = src.trim();
  if (/^https:\/\/[^\s"<>]+$/i.test(value)) return value;
  if (value.startsWith(BLOG_IMAGE_PATH) && /^[0-9a-f-]{36}\.(png|jpg|webp|gif)$/.test(value.slice(BLOG_IMAGE_PATH.length))) return value;
  return null;
}

/** The anchor name of a heading, so a reader can link to a section. */
export function headingId(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}

const INLINE =
  /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|\*\*(.+?)\*\*|__(.+?)__|\*([^*\s][^*]*?)\*|`([^`]+)`/;

/** Reads bold, italics, code, links and pictures inside one line of text. */
export function parseInline(source: string): Inline[] {
  const out: Inline[] = [];
  let rest = source.replace(/<\/?[a-z][^>]*>/gi, "");
  while (rest !== "") {
    const match = INLINE.exec(rest);
    if (!match) {
      out.push({ t: "text", v: rest });
      break;
    }
    if (match.index > 0) out.push({ t: "text", v: rest.slice(0, match.index) });
    const [whole, alt, src, label, href, strong, strong2, em, code] = match;
    if (src !== undefined) {
      const safe = safeImageSrc(src);
      if (safe) out.push({ t: "img", src: safe, alt: alt ?? "" });
    } else if (href !== undefined) {
      const safe = safeHref(href);
      const inner = parseInline(label ?? "");
      out.push(...(safe ? [{ t: "link", href: safe, c: inner } as const] : inner));
    } else if (strong !== undefined || strong2 !== undefined) {
      out.push({ t: "strong", c: parseInline(strong ?? strong2 ?? "") });
    } else if (em !== undefined) {
      out.push({ t: "em", c: parseInline(em) });
    } else if (code !== undefined) {
      out.push({ t: "code", v: code });
    }
    rest = rest.slice(match.index + whole.length);
  }
  return out.filter((piece) => piece.t !== "text" || piece.v !== "");
}

/** The words of some inline pieces, for headings' anchors and plain summaries. */
export function plainText(pieces: readonly Inline[]): string {
  return pieces
    .map((piece) => (piece.t === "text" || piece.t === "code" ? piece.v : piece.t === "img" ? "" : plainText(piece.c)))
    .join("");
}

const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s+/;
const ORDERED = /^\s*\d+[.)]\s+/;
const HIDDEN_BLOCK = /^<(script|style|iframe|!--)/i;
const IMAGE_LINE = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/;

function cells(line: string): string[] {
  return line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
}

/** Reads a whole post into blocks, one paragraph, heading, list or picture at a time. */
export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  const used = new Map<string, number>();
  let i = 0;

  const heading = (level: number, text: string): Block => {
    const c = parseInline(text);
    const base = headingId(plainText(c)) || "section";
    const seen = used.get(base) ?? 0;
    used.set(base, seen + 1);
    return { t: level <= 2 ? "h2" : "h3", id: seen === 0 ? base : `${base}-${seen + 1}`, c };
  };

  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();

    if (trimmed === "") {
      i += 1;
      continue;
    }
    if (trimmed.startsWith("```")) {
      const code: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? "").trim().startsWith("```")) {
        code.push(lines[i] ?? "");
        i += 1;
      }
      i += 1;
      blocks.push({ t: "code", v: code.join("\n") });
      continue;
    }
    if (HIDDEN_BLOCK.test(trimmed)) {
      const closes = /^<(script|style)\b/i.exec(trimmed);
      while (i < lines.length && (lines[i] ?? "").trim() !== "") {
        if (closes && new RegExp(`</${closes[1]}>`, "i").test(lines[i] ?? "")) {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }
    const head = /^(#{1,6})\s+(.*?)\s*#*$/.exec(trimmed);
    if (head) {
      blocks.push(heading((head[1] ?? "").length, head[2] ?? ""));
      i += 1;
      continue;
    }
    if (/^([-*_])(\s*\1){2,}$/.test(trimmed)) {
      blocks.push({ t: "hr" });
      i += 1;
      continue;
    }
    const picture = IMAGE_LINE.exec(trimmed);
    if (picture) {
      const src = safeImageSrc(picture[2] ?? "");
      if (src) blocks.push({ t: "figure", src, alt: picture[1] ?? "" });
      i += 1;
      continue;
    }
    if (trimmed.startsWith(">")) {
      const quote: string[] = [];
      while (i < lines.length && (lines[i] ?? "").trim().startsWith(">")) {
        quote.push((lines[i] ?? "").trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push({ t: "quote", c: parseInline(quote.join(" ")) });
      continue;
    }
    if (trimmed.startsWith("|") && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] ?? "")) {
      const head = cells(trimmed).map(parseInline);
      const rows: Inline[][][] = [];
      i += 2;
      while (i < lines.length && (lines[i] ?? "").trim().startsWith("|")) {
        rows.push(cells(lines[i] ?? "").map(parseInline));
        i += 1;
      }
      blocks.push({ t: "table", head, rows });
      continue;
    }
    if (LIST_ITEM.test(line)) {
      const ordered = ORDERED.test(line);
      const items: Inline[][] = [];
      let current = "";
      while (i < lines.length && (lines[i] ?? "").trim() !== "") {
        const next = lines[i] ?? "";
        if (LIST_ITEM.test(next)) {
          if (current !== "") items.push(parseInline(current));
          current = next.replace(LIST_ITEM, "");
        } else {
          current += ` ${next.trim()}`;
        }
        i += 1;
      }
      if (current !== "") items.push(parseInline(current));
      blocks.push({ t: ordered ? "ol" : "ul", items });
      continue;
    }
    const paragraph: string[] = [];
    while (i < lines.length) {
      const next = (lines[i] ?? "").trim();
      if (paragraph.length > 0 && (next === "" || /^(#{1,6}\s|```|>)/.test(next) || HIDDEN_BLOCK.test(next) || LIST_ITEM.test(lines[i] ?? "") || IMAGE_LINE.test(next))) break;
      paragraph.push(next);
      i += 1;
    }
    if (paragraph.length > 0) blocks.push({ t: "p", c: parseInline(paragraph.join(" ")) });
  }
  return blocks;
}

/** Minutes to read a post, at about 220 words a minute, never less than one. */
export function readingMinutes(source: string): number {
  const words = source.replace(/[#>*_`|[\]()!-]/g, " ").split(/\s+/).filter((word) => word !== "").length;
  return Math.max(1, Math.round(words / 220));
}
