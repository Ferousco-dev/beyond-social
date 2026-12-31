import assert from "node:assert/strict";
import { test } from "node:test";

import { cardsOf, sharedPerson, shelvesOf } from "./cards.ts";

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

test("taking the voice off one asset leaves it on the others, and its own voice still counts", () => {
  const quiet = { ...second, shared_voice: false };
  assert.deepEqual(shown([me, home, quiet], [face, voice, room]), [["home", "f", "v", "r"], ["second", "f"]]);
  assert.deepEqual(shown([me, quiet], [face, voice, { id: "own", kind: "voice", group_id: "second" }]), [["second", "f", "own"]]);
  assert.deepEqual(sharedPerson([me, home, quiet], [face, voice, room]), [face, voice]);
});

test("the shared voice stays until consent is given for the asset's own", () => {
  const own = { id: "own", kind: "voice", group_id: "home", consent_at: null };
  assert.deepEqual(cardsOf([me, home], [voice, own]).map((card) => card.items.map((item) => item.id)), [["v", "own"]]);
});

test("nothing saved is left outside People and Properties", () => {
  const empty = { id: "avatar001", kind: "" };
  const files = [
    { id: "alvin", kind: "face", group_id: null },
    { id: "own", kind: "face", group_id: "home" },
    { id: "spoken", kind: "voice", group_id: null },
    face,
    room,
    { id: "kitchen2", kind: "environment", group_id: null },
    { id: "gone", kind: "environment", group_id: "deleted" },
    { id: "setup-photo", kind: "environment", group_id: "me" },
  ];
  const shelves = shelvesOf([me, home, empty], files);
  assert.deepEqual(shelves.people.map((file) => file.id), ["alvin", "own", "spoken", "f"]);
  assert.deepEqual(shelves.properties.map((property) => [property.group.id, ...property.items.map((file) => file.id)]), [["home", "r"], ["avatar001"]]);
  assert.deepEqual(shelves.unsorted.map((file) => file.id), ["kitchen2", "gone", "setup-photo"]);
  const placed = [...shelves.people, ...shelves.properties.flatMap((property) => property.items), ...shelves.unsorted];
  assert.deepEqual(placed.map((file) => file.id).sort(), files.map((file) => file.id).sort());
});
