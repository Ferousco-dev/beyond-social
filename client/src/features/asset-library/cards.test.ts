import assert from "node:assert/strict";
import { test } from "node:test";

import { cardsOf } from "./cards.ts";

const me = { id: "me", kind: "person" };
const home = { id: "home", kind: "place" };
const second = { id: "second", kind: "" };
const face = { id: "f", kind: "face", group_id: "me" };
const voice = { id: "v", kind: "voice", group_id: "me" };
const room = { id: "r", kind: "environment", group_id: "home" };
const shown = (groups: Parameters<typeof cardsOf>[0], files: readonly { id: string; kind: string; group_id: string }[]) =>
  cardsOf(groups, files).map((card) => [card.group.id, ...card.items.map((item) => item.id)]);

test("every asset holds the face and voice from setup, and the person is not a card", () => {
  assert.deepEqual(shown([me, home, second], [face, voice, room]), [["home", "f", "v", "r"], ["second", "f", "v"]]);
});

test("an asset with its own face uses that one and keeps the shared voice", () => {
  assert.deepEqual(shown([me, home], [face, voice, room, { id: "other", kind: "face", group_id: "home" }]), [["home", "v", "r", "other"]]);
});

test("nothing saved is hidden when the person is the only group, or holds photos", () => {
  assert.deepEqual(shown([me], [face]), [["me", "f"]]);
  assert.deepEqual(shown([me, home], [face, { id: "p", kind: "environment", group_id: "me" }]), [["me", "f", "p"], ["home", "f"]]);
});
