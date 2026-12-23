/**
 * A pinned section: it is taller than the screen, its content stays in view
 * while the page scrolls past, and that scrolling moves the content sideways.
 */

/** How far through the pinned stretch the page is, from 0 (first step) to 1 (last step). */
export function pinProgress(box: { readonly top: number; readonly height: number; readonly viewport: number }): number {
  const travel = box.height - box.viewport;
  if (travel <= 0) return 0;
  return Math.round(Math.min(1, Math.max(0, -box.top / travel)) * 1000) / 1000;
}

/** The page scroll position that shows the step after (1) or before (-1) the one in view. */
export function pinScrollTop(
  section: { readonly pageTop: number; readonly height: number; readonly viewport: number },
  progress: number,
  steps: number,
  direction: 1 | -1,
): number {
  const stops = Math.max(1, steps - 1);
  const at = progress * stops;
  const next = direction === 1 ? Math.floor(at + 0.01) + 1 : Math.ceil(at - 0.01) - 1;
  const stop = Math.min(stops, Math.max(0, next));
  return Math.round(section.pageTop + (stop / stops) * (section.height - section.viewport));
}
