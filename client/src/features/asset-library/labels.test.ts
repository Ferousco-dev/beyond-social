import assert from "node:assert/strict";
import { test } from "node:test";

import { freeLabel, givenName } from "./labels.ts";

test("two files can be given the same name, and the second gets a number", () => {
  assert.equal(freeLabel("Kitchen", []), "Kitchen");
  assert.equal(freeLabel("Kitchen", ["kitchen"]), "Kitchen 2");
  assert.equal(freeLabel("Kitchen", ["Kitchen", "Kitchen 2"]), "Kitchen 3");
});

test("a file nobody named shows an empty name", () => {
  assert.equal(givenName("Photo 12"), "");
  assert.equal(givenName("Master bedroom"), "Master bedroom");
});
