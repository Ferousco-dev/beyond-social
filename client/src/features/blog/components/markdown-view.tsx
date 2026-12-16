import Image from "next/image";
import { Fragment, type ReactNode } from "react";

import { parseMarkdown, type Block, type Inline } from "../markdown";

function InlineView({ pieces }: { readonly pieces: readonly Inline[] }): ReactNode {
  return pieces.map((piece, index) => {
    switch (piece.t) {
      case "text":
        return <Fragment key={index}>{piece.v}</Fragment>;
      case "strong":
        return <strong key={index}><InlineView pieces={piece.c} /></strong>;
      case "em":
        return <em key={index}><InlineView pieces={piece.c} /></em>;
      case "code":
        return <code key={index}>{piece.v}</code>;
      case "img":
        return <Image key={index} src={piece.src} alt={piece.alt} width={640} height={360} unoptimized className="blog-inline-img" />;
      case "link": {
        const outside = /^https?:/i.test(piece.href);
        return (
          <a key={index} href={piece.href} {...(outside ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
            <InlineView pieces={piece.c} />
          </a>
        );
      }
    }
  });
}

function BlockView({ block }: { readonly block: Block }): ReactNode {
  switch (block.t) {
    case "h2":
      return <h2 id={block.id}><InlineView pieces={block.c} /></h2>;
    case "h3":
      return <h3 id={block.id}><InlineView pieces={block.c} /></h3>;
    case "p":
      return <p><InlineView pieces={block.c} /></p>;
    case "ul":
    case "ol": {
      const List = block.t;
      return <List>{block.items.map((item, index) => <li key={index}><InlineView pieces={item} /></li>)}</List>;
    }
    case "quote":
      return <blockquote><InlineView pieces={block.c} /></blockquote>;
    case "code":
      return <pre><code>{block.v}</code></pre>;
    case "hr":
      return <hr />;
    case "figure":
      return (
        <figure>
          <Image src={block.src} alt={block.alt} width={1440} height={810} unoptimized sizes="(min-width: 768px) 720px, 100vw" />
          {block.alt !== "" ? <figcaption>{block.alt}</figcaption> : null}
        </figure>
      );
    case "table":
      return (
        <div className="blog-table">
          <table>
            <thead><tr>{block.head.map((cell, index) => <th key={index}><InlineView pieces={cell} /></th>)}</tr></thead>
            <tbody>
              {block.rows.map((row, r) => <tr key={r}>{row.map((cell, c) => <td key={c}><InlineView pieces={cell} /></td>)}</tr>)}
            </tbody>
          </table>
        </div>
      );
  }
}

/** A post's text, drawn from Markdown as headings, lists, quotes, tables and pictures. */
export function MarkdownView({ source }: { readonly source: string }): ReactNode {
  return (
    <div className="blog-prose">
      {parseMarkdown(source).map((block, index) => <BlockView key={index} block={block} />)}
    </div>
  );
}
