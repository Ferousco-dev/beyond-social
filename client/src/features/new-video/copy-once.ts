import type { CopyStart } from "./copy-actions.ts";

const BUSY_PAUSE_MS = 3000;
const BUSY_TRIES = 60;

/**
 * Starts one copy for each link while the page is open, since every copy is
 * paid for. When too many are being made at once it waits its turn, for as
 * long as the video is still wanted.
 */
export function copyOnce(start: (url: string) => Promise<CopyStart>, pause: (ms: number) => Promise<void>) {
  const copies = new Map<string, Promise<CopyStart>>();

  function forget(url: string): void {
    copies.delete(url);
  }

  async function get(url: string, wanted: () => boolean): Promise<CopyStart> {
    for (let tries = 1; ; tries += 1) {
      const copy = copies.get(url) ?? start(url);
      copies.set(url, copy);
      const result = await copy.catch((error: unknown) => {
        if (copies.get(url) === copy) forget(url);
        throw error;
      });
      if (result.status === "ok") return result;
      if (copies.get(url) === copy) forget(url);
      if (!result.busy || !wanted() || tries === BUSY_TRIES) return result;
      await pause(BUSY_PAUSE_MS);
      if (!wanted()) return result;
    }
  }

  return { get, forget };
}
