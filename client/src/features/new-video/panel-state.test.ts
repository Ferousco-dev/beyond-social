import assert from "node:assert/strict";
import { test } from "node:test";

import { optionAfter, panelsKey } from "./panel-state.ts";

test("a re-render that only adds the open option keeps the panel, and what was typed in it", () => {
  assert.equal(panelsKey({ option: "idea" } as Parameters<typeof panelsKey>[0]), panelsKey({}));
});

test("a real navigation to another draft or link starts the panels afresh", () => {
  assert.notEqual(panelsKey({ link: "https://shop.example/serum" }), panelsKey({}));
  assert.notEqual(panelsKey({ job: "a" }), panelsKey({ job: "b" }));
});

test("the address catching up with the open box leaves it open", () => {
  assert.equal(optionAfter(null, "idea", "idea"), "idea");
  assert.equal(optionAfter("idea", "idea", null), null);
});

test("a link to another option opens that option", () => {
  assert.equal(optionAfter(null, "trending", null), "trending");
  assert.equal(optionAfter("idea", "link", "idea"), "link");
});
