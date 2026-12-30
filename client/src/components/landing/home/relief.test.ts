import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { RELIEFS } from "../../../lib/marketing/landing.ts";

test("the homepage names the client's four problems first, in his order", () => {
  assert.deepEqual(RELIEFS.slice(0, 4).map((relief) => relief.title), ["Save time", "Save money", "No camera nerves", "Know what works"]);
  assert.match(readFileSync(new URL("../../../app/page.tsx", import.meta.url), "utf8"), /<HomeWhy \/>\s*<HomeRelief \/>/u);
});

test("the section quotes no plan price, so it stays true when plans change", () => {
  for (const { before, after } of RELIEFS) assert.doesNotMatch(`${before} ${after}`, /\$\s?\d/u);
});
