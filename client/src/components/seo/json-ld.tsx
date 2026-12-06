import { type ReactNode } from "react";

/**
 * Structured data for search engines. React writes the JSON as the script's
 * text and escapes any closing tag inside it, so no raw HTML is needed.
 */
export function JsonLd({ data }: { readonly data: readonly Record<string, unknown>[] }): ReactNode {
  return <script type="application/ld+json">{JSON.stringify(data)}</script>;
}
