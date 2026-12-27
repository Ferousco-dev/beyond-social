import assert from "node:assert/strict";
import { test } from "node:test";

import { colourWords, isKeyWord, keyOf, pickKeyWords, toggleKeyWord } from "./key-words.ts";

test("numbers, mid-sentence names and home features are picked as key words, each idea in its own colour", () => {
  const words = "I usually pick the East side, but this home has a pool and is 5 minutes from Yew Tee MRT.".split(" ");
  const picked = pickKeyWords(words);
  assert.ok("east" in picked);
  assert.ok("pool" in picked);
  assert.ok("5" in picked);
  assert.equal("i" in picked, false);
  assert.equal("usually" in picked, false);
  assert.notEqual(picked["east"], picked["pool"]);
});

test("key words stay sparse so colour stands out", () => {
  const picked = pickKeyWords("pool pool view balcony kitchen dining park".split(" "));
  assert.ok(Object.keys(picked).length <= 3);
});

test("named words are coloured whatever their case or punctuation", () => {
  assert.equal(keyOf("“West,”"), "west");
  assert.deepEqual(colourWords({ pool: "#4fc3f7" }, "West Side, 5 minutes", "#3ddc84"), { pool: "#4fc3f7", west: "#3ddc84", side: "#3ddc84", "5": "#3ddc84", minutes: "#3ddc84" });
});

test("a name of several words and a number with its unit are coloured together, in one colour", () => {
  const picked = pickKeyWords("This home is 5 minutes from Yew Tee MRT, honestly.".split(" "));
  assert.equal(picked["minutes"], picked["5"]);
  assert.equal(picked["tee"], picked["yew"]);
  assert.equal(picked["mrt"], picked["yew"]);
  assert.notEqual(picked["yew"], picked["5"]);
  assert.equal("honestly" in picked, false);
});

test("pressing a word makes it a key word, and pressing it again makes it ordinary, whatever its punctuation", () => {
  const on = toggleKeyWord({ pool: "#3ddc84" }, "HUGE,", "#ffd400");
  assert.deepEqual(on, { pool: "#3ddc84", huge: "#ffd400" });
  assert.equal(isKeyWord(on, "huge"), "#ffd400");
  assert.deepEqual(toggleKeyWord(on, "Huge", "#ffd400"), { pool: "#3ddc84" });
  assert.equal(isKeyWord(undefined, "pool"), null);
  assert.deepEqual(toggleKeyWord(undefined, "...", "#ffd400"), {});
});
