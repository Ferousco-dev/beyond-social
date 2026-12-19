"use client";

import { preloadLibrary } from "@/features/asset-library/use-library";
import { useOnMount } from "@/lib/hooks/use-page-effects";

import { warmAccounts } from "../lib/warm-accounts";

/** A moment after the editor first draws, so warming never competes with opening it. */
const WARM_AFTER_MS = 800;

/**
 * Loads everything the editor may need next while the person works: every
 * panel, the export engine, their saved music and their accounts. Opening any
 * of them later shows what is there instead of a loading state.
 */
export function useWarmEditor(): void {
  useOnMount(() => {
    const timer = window.setTimeout(() => {
      preloadLibrary();
      warmAccounts();
      void Promise.all([
        import("../components/panels/captions-panel"),
        import("../components/panels/music-panel"),
        import("../components/panels/voice-panel"),
        import("../components/panels/text-panel"),
        import("../components/panels/inspector-panel"),
        import("../lib/export"),
      ]).catch(() => undefined);
    }, WARM_AFTER_MS);
    return () => window.clearTimeout(timer);
  });
}
