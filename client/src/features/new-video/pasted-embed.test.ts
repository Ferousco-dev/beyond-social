import assert from "node:assert/strict";
import { test } from "node:test";

import { pastedEmbedUrl } from "./pasted-embed.ts";

test("a pasted Instagram or YouTube link plays in that site's own player", () => {
  assert.equal(pastedEmbedUrl("https://www.instagram.com/reel/DAbc123xyz/"), "https://www.instagram.com/p/DAbc123xyz/embed/");
  assert.equal(pastedEmbedUrl("https://youtube.com/shorts/dQw4w9WgXcQ"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(pastedEmbedUrl("https://youtu.be/dQw4w9WgXcQ"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
});

test("TikTok and anything else get no player, since TikTok's stays blank", () => {
  assert.equal(pastedEmbedUrl("https://www.tiktok.com/@ladyyclaireproperties/video/7719729767481707797"), null);
  assert.equal(pastedEmbedUrl("https://evil.example/video/1"), null);
  assert.equal(pastedEmbedUrl("http://www.instagram.com/reel/DAbc123xyz/"), null);
  assert.equal(pastedEmbedUrl("not a link"), null);
});
