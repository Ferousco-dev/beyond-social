import assert from "node:assert/strict";
import { test } from "node:test";

import { inTopic, postLimit, slugFromTitle, topicSlug, topicsOf } from "./posts.ts";

test("the blog never asks the API for more posts than it allows", () => {
  assert.equal(postLimit(200), 100, "the sitemap once asked for 200 and got nothing back");
  assert.equal(postLimit(0), 1);
  assert.equal(postLimit(20), 20);
});

test("topics come from post categories, once each", () => {
  const posts = [{ category: "Growth" }, { category: "" }, { category: "Product news" }, { category: "growth" }];
  assert.deepEqual(topicsOf(posts), ["Growth", "Product news"]);
  assert.equal(topicSlug("Product news"), "product-news");
  assert.equal(inTopic(posts, "growth").length, 2);
  assert.equal(inTopic(posts, undefined).length, 4);
});

test("a title suggests a clean slug", () => {
  assert.equal(slugFromTitle("How to Grow on TikTok in 2027!"), "how-to-grow-on-tiktok-in-2027");
  assert.equal(slugFromTitle("Café & crème"), "cafe-creme");
  assert.equal(slugFromTitle("!!!"), "");
});
