import assert from "node:assert/strict";
import { test } from "node:test";

import * as pack from "simple-icons";

import { PLATFORM_MARKS } from "./platform-marks.ts";

test("every platform logo is the official one", () => {
  const official = { tiktok: pack.siTiktok, instagram: pack.siInstagram, facebook: pack.siFacebook, youtube: pack.siYoutube, whatsapp: pack.siWhatsapp };
  assert.deepEqual(Object.keys(PLATFORM_MARKS).sort(), Object.keys(official).sort());
  for (const [name, icon] of Object.entries(official)) {
    assert.deepEqual(PLATFORM_MARKS[name], { title: icon.title, hex: icon.hex, path: icon.path }, name);
  }
});
