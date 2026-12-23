import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("./asset-tile.tsx", import.meta.url), "utf8");

test("every kind of asset tile lets a face or voice be consented, so the picker never blocks it for good", () => {
  const tiles = source.split(/\nfunction |\nexport function /u).filter((part) => /^\w+Tile\(/u.test(part));
  assert.ok(tiles.length >= 2, "expected the picture tile and the sound tile");
  for (const tile of tiles) {
    const name = /^(\w+)/u.exec(tile)?.[1];
    assert.match(tile, /<ConsentBadge /u, `${name ?? "a tile"} must show the consent step`);
  }
});
