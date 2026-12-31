import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { READY_MUSIC, songSrc } from "./ready-music.ts";

const PUBLIC = path.resolve(import.meta.dirname, "../../../../public");

test("every ready-made song is there, small enough for a phone, and has its source written down", () => {
  assert.ok(READY_MUSIC.length >= 6);
  for (const song of READY_MUSIC) {
    const file = path.join(PUBLIC, songSrc(song));
    assert.ok(existsSync(file), `${song.name} has no file`);
    assert.ok(statSync(file).size < 2_500_000, `${song.name} is too heavy`);
    assert.ok(readFileSync(path.join(PUBLIC, "music/CREDITS.md"), "utf8").includes(song.file), `${song.name} has no source`);
  }
});
