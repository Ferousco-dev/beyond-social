import { strict as assert } from "node:assert";
import { test } from "node:test";

import { isTikTokFile, tikTokEmbedUrl } from "./url.ts";

test("a TikTok post plays in TikTok's own embed player", () => {
  assert.equal(tikTokEmbedUrl("7301234567890123456"), "https://www.tiktok.com/player/v1/7301234567890123456?autoplay=1&description=0&music_info=0&rel=0");
  assert.equal(tikTokEmbedUrl("../evil"), null);
});

test("TikTok's own file links are sent to the player, other hosts play as files", () => {
  assert.ok(isTikTokFile("https://v16-webapp.tiktok.com/video/abc.mp4"));
  assert.ok(isTikTokFile("https://p16-sign.tiktokcdn-us.com/obj/x.mp4"));
  assert.ok(!isTikTokFile("https://api.apify.com/v2/key-value-stores/x/records/video.mp4"));
  assert.ok(!isTikTokFile("not a url"));
});
