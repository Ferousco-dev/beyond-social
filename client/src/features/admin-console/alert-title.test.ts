import assert from "node:assert/strict";
import { test } from "node:test";

import { alertTitle } from "./alert-title.ts";

test("a crash is never called a refused key", () => {
  assert.equal(alertTitle({ kind: "server_error", provider: "GET /api/v1/jobs" }), "Server error · GET /api/v1/jobs");
  assert.equal(alertTitle({ kind: "page_error", provider: "/editor" }), "Page crashed · /editor");
  assert.equal(alertTitle({ kind: "auth", provider: "kie" }), "KIE · key refused");
  assert.equal(alertTitle({ kind: "quota", provider: "apify" }), "Apify · running out of credit");
  assert.equal(alertTitle({ kind: "ledger_mismatch", provider: "credits" }), "Credits · balance does not match its history");
});
