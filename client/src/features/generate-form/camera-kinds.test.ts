import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { CAMERA_KINDS, cameraKindOf, cameraLine } from "./camera-kinds.ts";

test("the form offers exactly the cameras the server knows", () => {
  const go = readFileSync(new URL("../../../../server/internal/look/look.go", import.meta.url), "utf8");
  const list = go.slice(go.indexOf("var Cameras"), go.indexOf("// settings maps"));
  const server = [...list.matchAll(/^\s*"([a-z-]+)":/gmu)].map((match) => match[1]);
  const client = CAMERA_KINDS.map((kind) => kind.value).filter(Boolean);
  assert.ok(server.length > 0, "the server list was found");
  assert.deepEqual(client, server);
});

test("a camera becomes one brief line, and an unknown saved one is the usual phone", () => {
  assert.equal(cameraLine("selfie"), "Camera: selfie");
  assert.equal(cameraLine(""), "");
  assert.equal(cameraKindOf("tripod"), "tripod");
  assert.equal(cameraKindOf("drone"), "");
});
