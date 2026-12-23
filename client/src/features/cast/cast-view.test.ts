import assert from "node:assert/strict";
import { test } from "node:test";

import { castPicture, castTitle, nameToSave, orDown } from "./cast-view.ts";

test("a cast member is shown by their close-up, or the scene when there is none", () => {
  assert.equal(castPicture({ portrait_url: "https://files.example/p", scene_url: "https://files.example/s" }), "https://files.example/p");
  assert.equal(castPicture({ portrait_url: "", scene_url: "https://files.example/s" }), "https://files.example/s");
});

test("a cast member with no name is still called something", () => {
  assert.equal(castTitle({ name: "  " }), "Unnamed");
  assert.equal(castTitle({ name: " Mei " }), "Mei");
});

test("a rename is sent only when it is a real, new, short name", () => {
  assert.equal(nameToSave("  Mei Lin ", "Mei"), "Mei Lin");
  assert.equal(nameToSave("Mei", "Mei"), null);
  assert.equal(nameToSave("   ", "Mei"), null);
  assert.equal(nameToSave("x".repeat(41), "Mei"), null);
  assert.equal(nameToSave("x".repeat(40), "Mei"), "x".repeat(40));
});

test("a save that throws counts as the service being down, so the change is put back", async () => {
  assert.deepEqual(await orDown(Promise.reject(new Error("network"))), { status: "unconfigured" });
  assert.deepEqual(await orDown(Promise.resolve({ status: "ok" as const })), { status: "ok" });
});
