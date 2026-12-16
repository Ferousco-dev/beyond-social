import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const file = (path: string): Buffer => readFileSync(new URL(`../../public/${path}`, import.meta.url));

test("emails show the same logo as the app icon", () => {
  assert.ok(file("brand/email-logo.png").equals(file("icons/icon-192.png")), "email-logo.png must be a copy of icons/icon-192.png");
});
