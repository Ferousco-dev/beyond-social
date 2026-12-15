import assert from "node:assert/strict";
import { test } from "node:test";

import { sameOrigin } from "./same-origin.ts";

test("only a page on this site may make a parallel call", () => {
  assert.equal(sameOrigin("https://app.example.com", "app.example.com"), true);
  assert.equal(sameOrigin("http://localhost:3005", "localhost:3005"), true);
  assert.equal(sameOrigin("https://evil.example", "app.example.com"), false);
  assert.equal(sameOrigin("https://app.example.com.evil.example", "app.example.com"), false);
  assert.equal(sameOrigin(null, "app.example.com"), false);
  assert.equal(sameOrigin("null", "app.example.com"), false);
});
