import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { placeInVideo, tick, videoOf } from "./tick.ts";
import type { AssetKind } from "./types.ts";

const file = (id: string, kind: AssetKind, agreed = true) => ({ id, kind, label: id, file_kind: kind === "voice" ? "audio" : "image", consent_at: agreed ? "2026-12-31" : null });
const ids = (files: readonly { id: string }[]): string[] => files.map((item) => item.id);

test("one person, one voice and any number of photos can be ticked, and the link carries them in order", () => {
  const all = [file("ada", "face"), file("room", "environment"), file("spoken", "voice"), file("ben", "face"), file("hall", "environment")];
  const ticked = all.reduce<readonly ReturnType<typeof file>[]>(tick, []);
  assert.deepEqual(ids(ticked), ["room", "spoken", "ben", "hall"]);
  assert.equal(placeInVideo(ticked, "hall"), 2);
  assert.equal(placeInVideo(ticked, "ben"), null);
  assert.equal(videoOf(ticked), "/dashboard/new?pick=room,spoken,ben,hall");
  assert.deepEqual(ids(tick(ticked, all[1]!)), ["spoken", "ben", "hall"]);
});

test("another copy of a ticked photo takes its place, so no picture is in a video twice", () => {
  const copy = (id: string) => ({ ...file(id, "environment"), file_key: "IMG_1.jpg:9" });
  const ticked = [copy("loose"), file("hall", "environment")].reduce<readonly ReturnType<typeof file>[]>(tick, []);
  assert.deepEqual(ids(tick(ticked, copy("filed"))), ["filed", "hall"]);
});

test("a face or voice nobody has agreed to cannot be ticked", () => {
  assert.deepEqual(tick([], file("stranger", "face", false)), []);
  assert.deepEqual(tick([], file("spoken", "voice", false)), []);
});

test("importing for a video says it is an import, so no card is left behind", () => {
  assert.match(readFileSync(new URL("../new-video/use-import.ts", import.meta.url), "utf8"), /createLibraryGroup\([^;]*, IMPORT_KIND\)/u);
});
