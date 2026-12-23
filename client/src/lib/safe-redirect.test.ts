import assert from "node:assert/strict";
import { test } from "node:test";

import { safeRedirect } from "./safe-redirect.ts";

test("same-origin paths are followed", () => {
  assert.equal(safeRedirect("/dashboard/library"), "/dashboard/library");
  assert.equal(safeRedirect("/editor/abc?x=1"), "/editor/abc?x=1");
});

test("anything that could leave the site falls back", () => {
  for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "evil.com", "javascript:alert(1)", "", null, undefined]) {
    assert.equal(safeRedirect(bad), "/dashboard", String(bad));
  }
  assert.equal(safeRedirect("//evil.com", "/home"), "/home");
});

test("a tab, newline or backslash cannot turn a path into another site", () => {
  for (const bad of ["/\t/evil.com", "/\n/evil.com", "/\r/evil.com", "/\t\\evil.com", "/a\\..\\\\evil.com", "/\u0000/evil.com", "/\u007f/evil.com"]) {
    assert.equal(safeRedirect(bad), "/dashboard", JSON.stringify(bad));
  }
});

test("whatever it returns stays on this site when the browser reads it", () => {
  const values = ["/dashboard", "/%2F%2Fevil.com", "/@evil.com", "/\t/evil.com", "/ /evil.com", "/.//evil.com"];
  for (const value of values) {
    const followed = new URL(safeRedirect(value), "https://beyond.example/login");
    assert.equal(followed.origin, "https://beyond.example", JSON.stringify(value));
  }
});
