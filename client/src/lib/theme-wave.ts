export interface Spot {
  readonly x: number;
  readonly y: number;
}

/** How far the furthest corner of the screen is from the spot. */
export function reach(spot: Spot, width: number, height: number): number {
  return Math.hypot(Math.max(spot.x, width - spot.x), Math.max(spot.y, height - spot.y));
}

/**
 * Changes the page inside a circle at the spot. Opening, the new look grows out
 * of it until it covers the screen. Closing, the old look shrinks back into it
 * and leaves the new one behind. The movement itself is `theme-wave` in
 * globals.css. Browsers that cannot, and people who asked for
 * less motion, get the change at once.
 */
export function changeInWave(spot: Spot, way: "open" | "close", change: () => void): void {
  if (typeof document.startViewTransition !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    change();
    return;
  }
  const root = document.documentElement;
  const turn = String(performance.now());
  root.dataset.themeWave = way;
  root.dataset.themeTurn = turn;
  root.style.setProperty("--wave-x", `${spot.x}px`);
  root.style.setProperty("--wave-y", `${spot.y}px`);
  root.style.setProperty("--wave-reach", `${reach(spot, window.innerWidth, window.innerHeight)}px`);
  const settle = (): void => {
    if (root.dataset.themeTurn !== turn) return;
    delete root.dataset.themeWave;
    delete root.dataset.themeTurn;
    for (const name of ["--wave-x", "--wave-y", "--wave-reach"]) root.style.removeProperty(name);
  };
  const move = document.startViewTransition(change);
  move.ready.catch(() => undefined);
  move.finished.then(settle, settle);
}
