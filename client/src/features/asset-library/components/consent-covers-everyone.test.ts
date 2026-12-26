import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(new URL("./asset-library.tsx", import.meta.url), "utf8");
const tile = readFileSync(new URL("./asset-tile.tsx", import.meta.url), "utf8");

test("one tick approves every face and voice still waiting, so the picker never blocks one for good", () => {
  assert.match(page, /<ConsentCheck\b/u, "People must show the one consent box");
  assert.match(page, /const awaiting = people\.filter\(\(file\) => !file\.pending && file\.consent_at === null\);/u, "every saved face and voice without consent must be counted, whatever it is filed under");
  assert.match(page, /if \(next\) for \(const file of awaiting\) void library\.consent\(file\);/u, "ticking must approve each one that is waiting");
  assert.match(page, /library\.add\(.*, groupId, agreed\)/u, "a face or voice added while the box is ticked must be approved as it saves");
});

test("the box never shows ticked while a face or voice is still waiting", () => {
  assert.match(page, /const agreed = awaiting\.length === 0 && /u, "a voice from a phone, or an approval that failed, must untick the box");
  assert.match(page, /takePhoneVoice\(.*, agreed\)/u, "a voice recorded on a phone while the box is ticked must be approved too");
});

test("no file asks for consent by itself", () => {
  assert.doesNotMatch(tile, /consent/iu);
});
