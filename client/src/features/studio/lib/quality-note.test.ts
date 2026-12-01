import assert from "node:assert/strict";
import { test } from "node:test";

import { qualityNote } from "./quality-note.ts";

test("a clip that passed or was never checked has nothing to say", () => {
  assert.equal(qualityNote({ video_url: "x" }), null);
  assert.equal(qualityNote(null), null);
  assert.equal(qualityNote({ quality: "odd" }), null);
});

test("a good remake says it was made again for free", () => {
  assert.equal(qualityNote({ quality: { remade: true, refunded: false } }), "Our AI spotted a fault in the first try and made it again for free.");
});

test("a refunded clip says why and that the credits went back", () => {
  const note = qualityNote({ quality: { remade: true, refunded: true, problems: ["melted text at 3 s"] } });
  assert.equal(note, "Our AI made this twice and both had faults (melted text at 3 s). You have the better one, and your credits were returned.");
});
