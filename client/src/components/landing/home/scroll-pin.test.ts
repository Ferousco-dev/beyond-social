import assert from "node:assert/strict";
import { test } from "node:test";

import { pinProgress, pinScrollTop } from "./scroll-pin.ts";

test("the steps stay at the first one until the section reaches the top of the screen", () => {
  assert.equal(pinProgress({ top: 400, height: 2400, viewport: 800 }), 0);
  assert.equal(pinProgress({ top: 0, height: 2400, viewport: 800 }), 0);
});

test("scrolling down moves through the steps, and the last one shows before the page moves on", () => {
  assert.equal(pinProgress({ top: -800, height: 2400, viewport: 800 }), 0.5);
  assert.equal(pinProgress({ top: -1600, height: 2400, viewport: 800 }), 1);
  assert.equal(pinProgress({ top: -3000, height: 2400, viewport: 800 }), 1);
});

test("a section no taller than the screen has nothing to move", () => {
  assert.equal(pinProgress({ top: -10, height: 800, viewport: 800 }), 0);
});

test("an arrow goes to the page position that shows the next or previous step", () => {
  const section = { pageTop: 1000, height: 2400, viewport: 800 };
  assert.equal(pinScrollTop(section, 0, 5, 1), 1400);
  assert.equal(pinScrollTop(section, 1, 5, 1), 2600);
  assert.equal(pinScrollTop(section, 0, 5, -1), 1000);
  assert.equal(pinScrollTop(section, 0.5, 5, -1), 1400);
});
