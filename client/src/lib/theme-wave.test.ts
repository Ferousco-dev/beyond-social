import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { changeInWave, reach } from "./theme-wave.ts";

const spot = { x: 900, y: 40 };

function browser(options: { readonly canMove: boolean; readonly lessMotion: boolean }): { moves: number } {
  const seen = { moves: 0 };
  const startViewTransition = (change: () => void): { ready: Promise<void>; finished: Promise<void> } => {
    seen.moves += 1;
    change();
    return { ready: Promise.resolve(), finished: Promise.resolve() };
  };
  const style = { setProperty: () => undefined, removeProperty: () => undefined };
  Object.assign(globalThis, {
    document: { documentElement: { dataset: {}, style }, ...(options.canMove ? { startViewTransition } : {}) },
    window: { innerWidth: 1000, innerHeight: 800, matchMedia: () => ({ matches: options.lessMotion }) },
  });
  return seen;
}

afterEach(() => {
  Reflect.deleteProperty(globalThis, "document");
  Reflect.deleteProperty(globalThis, "window");
});

test("the circle reaches the furthest corner from wherever the button is", () => {
  assert.equal(reach({ x: 0, y: 0 }, 300, 400), 500);
  assert.equal(reach({ x: 300, y: 400 }, 300, 400), 500);
  assert.equal(reach(spot, 1000, 800), Math.hypot(900, 760));
});

test("the theme changes once, at once when the browser cannot move it or less motion is asked for", () => {
  for (const [canMove, lessMotion, moves] of [[true, false, 1], [false, false, 0], [true, true, 0]] as const) {
    const seen = browser({ canMove, lessMotion });
    let changes = 0;
    changeInWave(spot, "open", () => (changes += 1));
    assert.deepEqual([changes, seen.moves], [1, moves]);
  }
});
