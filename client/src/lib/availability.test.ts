import assert from "node:assert/strict";
import test from "node:test";

import { routeAvailability } from "./availability.ts";

test("project management and editor routes are available", () => {
  for (const path of ["/dashboard/projects", "/editor", "/editor/123e4567-e89b-42d3-a456-426614174000"]) {
    assert.equal(routeAvailability(path), "available", path);
  }
});

test("unknown dashboard pages remain unavailable", () => {
  assert.equal(routeAvailability("/dashboard/legacy-reports"), "page-unavailable");
});
test("the editor's parallel calls are served, and other API routes stay off", () => {
  assert.equal(routeAvailability("/api/calls"), "available");
  assert.equal(routeAvailability("/api/calls/extra"), "api-unavailable");
  assert.equal(routeAvailability("/api/chat"), "api-unavailable");
});
