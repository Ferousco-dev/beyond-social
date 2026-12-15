import assert from "node:assert/strict";
import { test } from "node:test";

import { youTubeEmbedUrl } from "./url.ts";

test("a Short plays in the no-cookie player, and nothing else is embedded", () => {
  assert.equal(youTubeEmbedUrl("dQw4w9WgXcQ"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(youTubeEmbedUrl("x\"><script>"), null);
  assert.equal(youTubeEmbedUrl("short"), null);
});
