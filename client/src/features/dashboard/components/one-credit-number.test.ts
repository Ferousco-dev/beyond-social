import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const button = readFileSync(new URL("./user-button.tsx", import.meta.url), "utf8");

test("the account row shows the live balance, the same number as the credits card", () => {
  assert.match(button, /useBalance\(\)/u);
  assert.doesNotMatch(button, /\$\{user\.credits\} credits|\{user\.credits \?\? "-"\}/u, "a number read once at page load goes stale after a video is made");
});
