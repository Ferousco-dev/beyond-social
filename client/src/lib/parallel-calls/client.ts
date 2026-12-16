import type { ParallelCallName, ParallelCalls } from "./registry";

type Call<N extends ParallelCallName> = (...args: Parameters<ParallelCalls[N]>) => ReturnType<ParallelCalls[N]>;

/**
 * A server call that runs side by side with others, instead of waiting in the
 * one-at-a-time line Next.js keeps for server actions. Like a server action,
 * it rejects when the server cannot be reached.
 */
export function parallel<N extends ParallelCallName>(name: N): Call<N> {
  const run = async (...args: unknown[]): Promise<unknown> => {
    const response = await fetch("/api/calls", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, args }),
      cache: "no-store",
      credentials: "same-origin",
    });
    if (!response.ok) throw new Error("We could not reach Beyond Social just now. Check your internet connection and try again.");
    const body = (await response.json()) as { result: unknown };
    return body.result;
  };
  return run as unknown as Call<N>;
}
