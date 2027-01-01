import assert from "node:assert/strict";
import { test } from "node:test";

import { cardsOf, deletedWith, importsOf, samePicture, tickedOn, notInProperties, onceEach, sharedPerson, shelvesOf } from "./cards.ts";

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

const brought = { id: "brought", kind: "import" };

test("an import for one video never becomes a card, and its photos are still saved here", () => {
  const imported = { id: "i", kind: "environment", group_id: "brought" };
  const shelves = shelvesOf([me, home, brought], [face, room, imported]);
  assert.deepEqual(shelves.properties.map((property) => property.group.id), ["home"]);
  assert.deepEqual(shelves.unsorted, [imported]);
  assert.deepEqual(shown([me, home, brought], [face, voice, room, imported]), [["home", "f", "v", "r"]]);
});

test("the same picture uploaded for three videos is shown once", () => {
  const copies = [1, 2, 3].map((n) => ({ id: `living${n}`, file_key: "IMG_1.jpg:900" }));
  const once = onceEach([...copies, { id: "kitchen", file_key: "IMG_2.jpg:900" }, { id: "a", file_key: "" }, { id: "b", file_key: "" }]);
  assert.deepEqual(once.map((item) => [item.shown.id, item.copies.length]), [["living1", 3], ["kitchen", 1], ["a", 1], ["b", 1]]);
});

test("a ticked copy stays the one shown, and a named one is never replaced by a newer copy without a name", () => {
  const copies = [{ id: "new", label: "Photo 8", file_key: "k" }, { id: "named", label: "Kitchen", file_key: "k" }];
  assert.equal(onceEach(copies)[0]?.shown.id, "named");
  assert.equal(onceEach(copies, ["new"])[0]?.shown.id, "new");
});

test("a deleted picture takes its hidden copies, but never one in another property or a person", () => {
  const inHome = { id: "home1", kind: "environment", file_key: "k" };
  const hidden = { id: "hidden", kind: "environment", file_key: "k" };
  const other = { id: "other", kind: "environment", file_key: "z" };
  assert.deepEqual(notInProperties([hidden, other], [{ items: [inHome] }]), [other]);
  assert.deepEqual(deletedWith(inHome, [hidden, other]), [inHome, hidden]);
  assert.deepEqual(deletedWith({ ...inHome, kind: "face" }, [hidden]).length, 1);
});

test("a ticked photo hidden by a property is the property's copy, and every import it came with is offered", () => {
  const loose = { id: "loose", kind: "environment", file_key: "k", group_id: "one" };
  const again = { id: "again", kind: "environment", file_key: "k", group_id: "two" };
  const filed = { id: "filed", kind: "environment", file_key: "k", group_id: "home" };
  const all = [loose, again, filed];
  assert.deepEqual(tickedOn(["loose", "gone"], all, [filed]), [filed]);
  assert.deepEqual(tickedOn(["loose"], all, [filed, loose]), [loose]);
  const groups = [home, { id: "one", kind: "import" }, { id: "two", kind: "import" }, { id: "other", kind: "import" }];
  for (const file of all) assert.deepEqual(importsOf(file, all, groups).map((group) => group.id), ["one", "two"]);
  assert.equal(samePicture({ ...loose, kind: "face" }, { ...again, kind: "face" }), false);
});
