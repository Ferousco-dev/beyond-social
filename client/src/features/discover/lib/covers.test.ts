import { strict as assert } from "node:assert";
import { test } from "node:test";

import { isCoverAddress } from "./covers.ts";

test("only a known platform and a plain id reach the API", () => {
  assert.ok(isCoverAddress("tiktok", "7301234567890123456"));
  assert.ok(isCoverAddress("instagram", "Cx_9-ab"));
  for (const [platform, id] of [["youtube", "abc"], ["tiktok", "../x"], ["tiktok", ""], ["tiktok", "a%2Fb"]]) {
    assert.ok(!isCoverAddress(platform!, id!), `${platform}/${id}`);
  }
});
