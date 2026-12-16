import { strict as assert } from "node:assert";
import { existsSync, statSync } from "node:fs";
import { test } from "node:test";

import { VOICES, voiceSample } from "./voices.ts";

test("every voice has a sample to play before it is picked", () => {
  for (const voice of VOICES) {
    const file = new URL(`../../../public${voiceSample(voice.id)}`, import.meta.url);
    assert.ok(existsSync(file) && statSync(file).size > 1000, `${voice.name} has no sample at public${voiceSample(voice.id)}`);
  }
});
