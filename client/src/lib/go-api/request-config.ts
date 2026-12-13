type RequestMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

interface RequestOptions {
  readonly method?: RequestMethod;
  readonly anonymous?: boolean;
}

export function buildRequestConfig(options: RequestOptions = {}): RequestInit {
  return {
    method: options.method ?? "GET",
    ...(options.anonymous
      ? {
          cache: "force-cache" as const,
          next: { revalidate: 300 },
        }
      : {
          cache: "no-store" as const,
        }),
  };
}

/** A read a page waits on: past this the page shows without the data instead of spinning. */
export const READ_TIMEOUT_MS = 8_000;

/** A change, such as starting a generation, may wait on a provider. */
export const WRITE_TIMEOUT_MS = 45_000;

/** How long one call may take: what the caller asked for, else short for reads and long for changes. */
export function timeoutFor(options: { readonly method?: RequestMethod; readonly timeoutMs?: number } = {}): number {
  if (options.timeoutMs !== undefined) return options.timeoutMs;
  return (options.method ?? "GET") === "GET" ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS;
}
