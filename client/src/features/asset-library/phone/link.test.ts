import assert from "node:assert/strict";
import { test } from "node:test";

import { phoneLinkUrl, qrPath, secretFromHash } from "./link.ts";

const secret = "a".repeat(43);

test("the phone link keeps the secret after #, out of server logs", () => {
  assert.equal(phoneLinkUrl("https://beyond.example/", secret), `https://beyond.example/record#${secret}`);
});

test("only a well-formed secret is read from the address bar", () => {
  assert.equal(secretFromHash(`#${secret}`), secret);
  assert.equal(secretFromHash(""), null);
  assert.equal(secretFromHash(`#${secret}x`), null);
  assert.equal(secretFromHash("#../../etc"), null);
});

test("the QR code draws a square for each dark cell inside a border", () => {
  const { size, d } = qrPath(phoneLinkUrl("https://beyond.example", secret));
  assert.ok(size >= 29, `size ${size}`);
  assert.match(d, /^M\d+ \d+h1v1h-1z/u);
  assert.doesNotMatch(d, /M[01] /u, "the border stays light");
});
