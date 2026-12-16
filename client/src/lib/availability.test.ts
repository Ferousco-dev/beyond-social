import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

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

test("every page and route the app ships is served (16 Dec 2026: project pictures were refused)", () => {
  const app = fileURLToPath(new URL("../app", import.meta.url));
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => (statSync(path.join(dir, name)).isDirectory() ? walk(path.join(dir, name)) : [path.join(dir, name)]));
  const blocked = walk(app)
    .filter((file) => /\/(page\.tsx|route\.ts)$/u.test(file))
    .map((file) => "/" + path.relative(app, path.dirname(file)).split(path.sep).filter((part) => !/^\(.*\)$/u.test(part)).map((part) => (part.startsWith("[") ? "123e4567-e89b-42d3-a456-426614174000" : part)).join("/"))
    .filter((url) => routeAvailability(url) !== "available");
  assert.deepEqual(blocked, []);
});
